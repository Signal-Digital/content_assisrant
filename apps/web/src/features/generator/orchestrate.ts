import "server-only";
import {
  AiError,
  estimateCostUsd,
  type BrandContext,
  type Generated,
  type ImageProvider,
  type ModelSettings,
  type SpeechProvider,
  type TextProvider,
} from "@content-assistant/ai";
import { z } from "zod";
import { getImageProvider, getSpeechProvider, getTextProvider } from "@/lib/ai";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import type { Json } from "@/lib/supabase/database.types";

type Admin = ReturnType<typeof createAdminClient>;

/** Garde-fous contre les abus (indépendants du solde de crédits). */
export const RATE_LIMITS = { perUserPerMinute: 5, perOrganizationPerDay: 200 } as const;

export type GenerationOutcome<R> =
  | { ok: true; generationId: string; result: R; replayed: boolean }
  | { ok: false; code: string; message: string };

const modelParamsSchema = z.object({
  effort: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  max_tokens: z.number().int().min(256).max(64000).default(8000),
});

const MSG = {
  inactive: "Votre entreprise n'est pas active : la génération est indisponible.",
  profile: "Complétez d'abord le profil de votre entreprise (au moins son nom et son activité) pour des contenus qui vous ressemblent.",
  unknownOperation: "Ce service est momentanément désactivé. Vos crédits n'ont pas été débités.",
  insufficient: (cost: number) =>
    `Crédits insuffisants : cette opération coûte ${cost} crédit${cost > 1 ? "s" : ""}. Vos crédits n'ont pas été débités.`,
  rateUser: "Vous avez lancé beaucoup de demandes en peu de temps. Patientez une minute avant de recommencer.",
  rateOrg: "La limite quotidienne de demandes de votre entreprise est atteinte. Réessayez demain.",
  pending: "Cette demande est déjà en cours de traitement. Patientez quelques secondes.",
  generic: "La génération a échoué. Vos crédits n'ont pas été débités. Réessayez dans quelques instants.",
};

export type OperationKey =
  | "ideas.generate"
  | "post.generate"
  | "image.remove_background"
  | "image.upscale"
  | "image.edit"
  | "image.generate"
  | "video.transcribe"
  | "plan.generate";

/** Ce que l'appelant reçoit pour produire le contenu (fournisseurs créés à la demande). */
export type GenerateContext = {
  /** Profil de marque ; toujours renseigné quand requireBrand vaut true (par défaut). */
  brand: BrandContext | null;
  settings: ModelSettings;
  text: () => TextProvider;
  image: () => ImageProvider;
  speech: () => SpeechProvider;
  /** Paramètres du modèle lus en base (ex. langue de transcription). */
  modelParams: Record<string, unknown>;
};

/** Résultat d'une opération facturée à l'unité : image, ou minute de son (et non au jeton). */
export type ImageGenerated<T> = { data: T; provider: string; promptVersion: string; model: string; images: number };
export type MinutesGenerated<T> = { data: T; provider: string; promptVersion: string; model: string; minutes: number };
type Produced<T> = Generated<T> | ImageGenerated<T> | MinutesGenerated<T>;

type RunArgs<T, R> = {
  user: { id: string; organization: { id: string; status: string } };
  operationKey: OperationKey;
  idempotencyKey: string;
  request: Record<string, unknown>;
  /** Exiger un profil de marque complet (textes). Les retouches photo n'en ont pas besoin. */
  requireBrand?: boolean;
  /** Nombre d'unités facturées (ex. minutes de vidéo) : coût = crédits de l'opération × quantité. */
  quantity?: number;
  generate: (ctx: GenerateContext) => Promise<Produced<T>>;
  /** Enregistre le contenu produit ; renvoie le résumé stocké dans la génération (identifiants créés). */
  persist: (admin: Admin, generationId: string, data: T) => Promise<R>;
};

/**
 * Déroulé d'une génération payante, toujours dans cet ordre :
 * 1. journal « en cours » avec la clé d'idempotence du formulaire (un double clic retrouve la même ligne) ;
 * 2. limites de débit ; 3. réservation des crédits ; 4. appel à l'IA ;
 * 5. enregistrement du contenu puis débit définitif — ou remboursement intégral en cas d'échec.
 * Le client admin est utilisé après vérification de l'utilisateur et de son entreprise par l'appelant.
 */
export async function runGeneration<T, R extends Record<string, unknown>>(args: RunArgs<T, R>): Promise<GenerationOutcome<R>> {
  const { user, operationKey, idempotencyKey } = args;
  const quantity = Math.max(1, Math.ceil(args.quantity ?? 1));
  const orgId = user.organization.id;
  const log = logger.child({ orgId, userId: user.id, operationKey });

  if (user.organization.status !== "active") return { ok: false, code: "org_inactive", message: MSG.inactive };

  const admin = createAdminClient();

  // Rejeu d'une demande déjà connue (double clic, rechargement).
  const existing = await findGeneration(admin, orgId, idempotencyKey);
  if (existing) return replay<R>(existing);

  const [{ data: op }, { data: brand }, { data: recent }] = await Promise.all([
    admin
      .from("credit_operation_costs")
      .select("credits, model, model_params, is_active")
      .eq("operation_key", operationKey)
      .maybeSingle(),
    admin
      .from("brand_profiles")
      .select(
        "business_name, sector, location, description, products_services, target_audience, marketing_goals, tone, tone_notes, social_networks, no_face_camera",
      )
      .eq("organization_id", orgId)
      .maybeSingle(),
    admin.rpc("ai_recent_generations", { p_org: orgId, p_user: user.id }).single(),
  ]);

  if (!op?.is_active || !op.model) return { ok: false, code: "operation_disabled", message: MSG.unknownOperation };
  if ((args.requireBrand ?? true) && (!brand?.business_name || !(brand.sector || brand.description)))
    return { ok: false, code: "profile_incomplete", message: MSG.profile };
  if (recent && recent.user_last_minute >= RATE_LIMITS.perUserPerMinute)
    return { ok: false, code: "rate_limited_user", message: MSG.rateUser };
  if (recent && recent.org_last_day >= RATE_LIMITS.perOrganizationPerDay)
    return { ok: false, code: "rate_limited_org", message: MSG.rateOrg };

  const params = modelParamsSchema.safeParse(op.model_params ?? {});
  const settings: ModelSettings = {
    model: op.model,
    effort: params.success ? params.data.effort : "medium",
    maxTokens: params.success ? params.data.max_tokens : 8000,
  };

  // 1. Journal « en cours ». Conflit = la même demande vient d'être lancée.
  const { data: gen, error: insertError } = await admin
    .from("ai_generations")
    .insert({
      organization_id: orgId,
      user_id: user.id,
      operation_key: operationKey,
      idempotency_key: idempotencyKey,
      request: args.request as { [key: string]: Json },
      model: settings.model,
    })
    .select("id")
    .single();
  if (insertError || !gen) {
    if (insertError?.code === "23505") {
      const again = await findGeneration(admin, orgId, idempotencyKey);
      if (again) return replay<R>(again);
    }
    log.error({ err: insertError }, "ai.generation_insert_failed");
    return { ok: false, code: "internal", message: MSG.generic };
  }

  const fail = async (code: string, message: string, detail?: string) => {
    await admin
      .from("ai_generations")
      .update({ status: "failed", error_code: code, error_message: (detail ?? message).slice(0, 1000), finished_at: new Date().toISOString() })
      .eq("id", gen.id);
    return { ok: false as const, code, message };
  };

  // 2. Réservation des crédits (clé dérivée de la génération : jamais deux réservations).
  const { data: reservationId, error: reserveError } = await admin.rpc("credits_reserve", {
    p_org: orgId,
    p_operation_key: operationKey,
    p_idempotency_key: `gen:${gen.id}`,
    p_quantity: quantity,
    p_actor: user.id,
  });
  if (reserveError || !reservationId) {
    if (reserveError?.code === "P0001") return fail("insufficient_credits", MSG.insufficient(op.credits * quantity));
    log.error({ err: reserveError }, "ai.reserve_failed");
    return fail("reserve_failed", MSG.generic, reserveError?.message);
  }
  await admin.from("ai_generations").update({ reservation_id: reservationId }).eq("id", gen.id);

  const release = async (reason: string) => {
    const { error } = await admin.rpc("credits_release", { p_reservation: reservationId, p_reason: reason });
    if (error) log.error({ err: error, reservationId }, "ai.release_failed");
  };

  // 3. Appel au fournisseur.
  const started = Date.now();
  let generated: Produced<T>;
  try {
    generated = await args.generate({
      brand: (brand as BrandContext | null) ?? null,
      settings,
      text: getTextProvider,
      image: getImageProvider,
      speech: getSpeechProvider,
      modelParams: (op.model_params ?? {}) as Record<string, unknown>,
    });
  } catch (error) {
    const aiError = error instanceof AiError ? error : null;
    log.warn({ err: error, code: aiError?.code }, "ai.provider_failed");
    await release(`échec IA : ${aiError?.code ?? "inconnu"}`);
    return fail(aiError?.code ?? "provider_error", aiError?.userMessage ?? MSG.generic, error instanceof Error ? error.message : undefined);
  }
  const latencyMs = Date.now() - started;

  // 4. Enregistrement du contenu, puis débit définitif.
  let result: R;
  try {
    result = await args.persist(admin, gen.id, generated.data);
  } catch (error) {
    log.error({ err: error }, "ai.persist_failed");
    await release("échec de l'enregistrement");
    return fail("persist_failed", MSG.generic, error instanceof Error ? error.message : undefined);
  }

  const { error: captureError } = await admin.rpc("credits_capture", { p_reservation: reservationId });
  if (captureError) log.error({ err: captureError, reservationId }, "ai.capture_failed");

  const u = "usage" in generated ? generated.usage : null;
  const model = u ? u.model : (generated as ImageGenerated<T> | MinutesGenerated<T>).model;
  const { data: pricing } = await admin
    .from("ai_model_pricing")
    .select("input_usd_per_mtok, output_usd_per_mtok, cache_read_usd_per_mtok, cache_write_usd_per_mtok, usd_per_image, usd_per_minute")
    .eq("model", model)
    .maybeSingle();

  const r5 = (n: number) => Math.round(n * 100000) / 100000;
  const cost = u
    ? estimateCostUsd(u, pricing)
    : !pricing
      ? null
      : "minutes" in generated
        ? r5(Number(pricing.usd_per_minute) * generated.minutes)
        : r5(Number(pricing.usd_per_image) * (generated as ImageGenerated<T>).images);
  await admin
    .from("ai_generations")
    .update({
      status: "succeeded",
      result: result as Json,
      prompt_version: generated.promptVersion,
      provider: generated.provider,
      model,
      input_tokens: u?.inputTokens ?? null,
      output_tokens: u?.outputTokens ?? null,
      cache_read_tokens: u?.cacheReadTokens ?? null,
      cache_creation_tokens: u?.cacheCreationTokens ?? null,
      cost_usd_estimated: cost,
      credits_charged: captureError ? null : op.credits * quantity,
      latency_ms: latencyMs,
      finished_at: new Date().toISOString(),
    })
    .eq("id", gen.id);

  log.info({ generationId: gen.id, latencyMs, model, costUsd: cost, provider: generated.provider }, "ai.generation_succeeded");
  return { ok: true, generationId: gen.id, result, replayed: false };
}

type GenerationRow = { id: string; status: string; result: Json | null; error_code: string | null };

async function findGeneration(admin: Admin, orgId: string, key: string): Promise<GenerationRow | null> {
  const { data } = await admin
    .from("ai_generations")
    .select("id, status, result, error_code")
    .eq("organization_id", orgId)
    .eq("idempotency_key", key)
    .maybeSingle();
  return data;
}

function replay<R>(row: GenerationRow): GenerationOutcome<R> {
  if (row.status === "succeeded") return { ok: true, generationId: row.id, result: row.result as R, replayed: true };
  if (row.status === "pending") return { ok: false, code: "pending", message: MSG.pending };
  return { ok: false, code: row.error_code ?? "failed", message: MSG.generic };
}
