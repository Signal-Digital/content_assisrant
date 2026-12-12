"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { IMAGE_PROMPT_VERSION, type IdeasRequest, type ImageResult, type PostRequest } from "@content-assistant/ai";
import { storeAiImage } from "@/features/studio/ai-store";
import { isDayKey, scheduledValue } from "@/features/calendar/dates";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { fieldErrorsOf } from "@/features/auth/schemas";
import { runGeneration, type ImageGenerated } from "./orchestrate";
import { ideasFormSchema, postEditSchema, postFormSchema, postImageDescription, postImageRatio, postImageSchema } from "./schemas";

export type GeneratorState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Identifiants des idées créées, pour les mettre en évidence. */
  ideaIds?: string[];
  /** Nouvelle clé d'idempotence pour la prochaine demande (une clé = une demande payée au plus une fois). */
  nextKey?: string;
};

const done = (s: Omit<GeneratorState, "nextKey">): GeneratorState => ({ ...s, nextKey: crypto.randomUUID() });

/** Génère 5 idées de publications (coût en crédits lu en base). */
export async function generateIdeasAction(_prev: GeneratorState, formData: FormData): Promise<GeneratorState> {
  const user = await requireUser();
  const parsed = ideasFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return done({ fieldErrors: fieldErrorsOf(parsed.error), error: "Certaines informations sont à corriger." });

  const req: IdeasRequest = {
    platform: parsed.data.platform ?? null,
    objective: parsed.data.objective ?? null,
    theme: parsed.data.theme ?? null,
  };

  const outcome = await runGeneration({
    user,
    operationKey: "ideas.generate",
    idempotencyKey: parsed.data.idempotency_key,
    request: req,
    generate: ({ text, brand, settings }) => text().generateIdeas(brand!, req, settings),
    persist: async (admin, generationId, ideas) => {
      const { data, error } = await admin
        .from("content_ideas")
        .insert(
          ideas.map((i) => ({
            organization_id: user.organization.id,
            created_by: user.id,
            title: i.title,
            description: i.description,
            platform: i.platform,
            format: i.format,
            objective: i.objective,
            hook: i.hook,
            creation_tip: i.creation_tip,
            generation_batch_id: generationId,
          })),
        )
        .select("id");
      if (error) throw error;
      return { idea_ids: (data ?? []).map((r) => r.id) };
    },
  });

  if (!outcome.ok) return done({ error: outcome.message });
  revalidatePath("/idees");
  revalidatePath("/tableau-de-bord");
  const ids = (outcome.result.idea_ids as string[] | undefined) ?? [];
  return done({ success: `${ids.length} nouvelles idées sont prêtes.`, ideaIds: ids });
}

/** Rédige une publication complète, puis ouvre l'éditeur. */
export async function generatePostAction(_prev: GeneratorState, formData: FormData): Promise<GeneratorState> {
  const user = await requireUser();
  const parsed = postFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return done({ fieldErrors: fieldErrorsOf(parsed.error), error: "Certaines informations sont à corriger." });
  const f = parsed.data;

  if (f.idea_id) {
    // L'idée doit appartenir à l'entreprise (lecture soumise aux règles RLS).
    const supabase = await createClient();
    const { data: idea } = await supabase
      .from("content_ideas")
      .select("id")
      .eq("id", f.idea_id)
      .eq("organization_id", user.organization.id)
      .maybeSingle();
    if (!idea) return done({ error: "Idée introuvable." });
  }

  const req: PostRequest = {
    platform: f.platform,
    format: f.format ?? null,
    subject: f.subject,
    objective: f.objective ?? null,
    length: f.length,
  };

  const outcome = await runGeneration({
    user,
    operationKey: "post.generate",
    idempotencyKey: f.idempotency_key,
    request: { ...req, idea_id: f.idea_id ?? null },
    generate: ({ text, brand, settings }) => text().generatePost(brand!, req, settings),
    persist: async (admin, generationId, post) => {
      const { data, error } = await admin
        .from("posts")
        .insert({
          organization_id: user.organization.id,
          created_by: user.id,
          idea_id: f.idea_id ?? null,
          platform: f.platform,
          format: f.format ?? null,
          title: post.title.slice(0, 200) || f.subject.slice(0, 80),
          hook: post.hooks[0] ?? null,
          hook_options: post.hooks,
          body: post.body.slice(0, 5000),
          cta: post.cta.slice(0, 300),
          hashtags: post.hashtags,
          image_prompt: post.image_description || null,
          scheduled_for: f.scheduled_date && isDayKey(f.scheduled_date) ? scheduledValue(f.scheduled_date) : null,
          generation_id: generationId,
        })
        .select("id")
        .single();
      if (error) throw error;
      if (f.idea_id) {
        await admin.from("content_ideas").update({ status: "used" }).eq("id", f.idea_id).eq("organization_id", user.organization.id);
      }
      return { post_id: data.id };
    },
  });

  if (!outcome.ok) return done({ error: outcome.message });
  revalidatePath("/bibliotheque");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/calendrier");
  redirect(`/redaction/${outcome.result.post_id as string}?nouveau=1${f.with_image ? "&image=1" : ""}`);
}

/** Enregistre les modifications d'une publication (brouillon ou finalisée). */
export async function savePostAction(_prev: GeneratorState, formData: FormData): Promise<GeneratorState> {
  const user = await requireUser();
  const parsed = postEditSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return done({ fieldErrors: fieldErrorsOf(parsed.error), error: "Certaines informations sont à corriger." });
  const { id, ...values } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .update({ ...values, hook: values.hook || null, body: values.body || null, cta: values.cta || null })
    .eq("id", id)
    .eq("organization_id", user.organization.id)
    .is("deleted_at", null)
    .select("id");
  if (error || !data?.length) {
    logger.error({ err: error, postId: id }, "post.save_failed");
    return done({ error: "L'enregistrement a échoué. Veuillez réessayer." });
  }
  revalidatePath("/bibliotheque");
  revalidatePath(`/redaction/${id}`);
  revalidatePath("/tableau-de-bord");
  return done({ success: values.status === "final" ? "Publication finalisée et enregistrée." : "Brouillon enregistré." });
}

/** Actions rapides sur une idée : favori, archivage, restauration. */
export async function updateIdeaAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const op = String(formData.get("op") ?? "");
  const update =
    op === "favorite"
      ? { is_favorite: true }
      : op === "unfavorite"
        ? { is_favorite: false }
        : op === "archive"
          ? { status: "archived" as const }
          : op === "restore"
            ? { status: "saved" as const }
            : null;
  if (!update || !/^[0-9a-f-]{36}$/i.test(id)) return;

  const supabase = await createClient();
  const { error } = await supabase.from("content_ideas").update(update).eq("id", id).eq("organization_id", user.organization.id);
  if (error) logger.error({ err: error, ideaId: id, op }, "idea.update_failed");
  revalidatePath("/idees");
  revalidatePath("/tableau-de-bord");
}

/** Met une publication à la corbeille (suppression douce). */
export async function trashPostAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("posts")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", user.organization.id);
  if (error) logger.error({ err: error, postId: id }, "post.trash_failed");
  revalidatePath("/bibliotheque");
  revalidatePath("/tableau-de-bord");
  redirect("/bibliotheque?supprime=1");
}

export type PostImageResult = { ok: true; assetId: string } | { ok: false; error: string; code?: string };

/**
 * Crée l'image d'illustration d'une publication (opération « image.generate », coût lu en base).
 * La description vient de l'IA de rédaction ; le format suit le réseau. L'image est enregistrée
 * dans la médiathèque, marquée « générée par IA », puis rattachée à la publication.
 * En cas d'échec, les crédits ne sont pas débités et le texte reste intact.
 */
export async function generatePostImageAction(input: { postId: string; key: string }): Promise<PostImageResult> {
  const user = await requireUser();
  const parsed = postImageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Demande invalide. Rechargez la page." };
  const org = user.organization.id;

  // La publication doit appartenir à l'entreprise (lecture soumise aux règles RLS).
  const supabase = await createClient();
  const { data: post } = await supabase
    .from("posts")
    .select("id, platform, format, title, hook, image_prompt")
    .eq("id", parsed.data.postId)
    .eq("organization_id", org)
    .is("deleted_at", null)
    .maybeSingle();
  if (!post) return { ok: false, error: "Publication introuvable." };

  const description = postImageDescription(post);
  const aspectRatio = postImageRatio(post.platform, post.format);

  const outcome = await runGeneration<ImageResult, { assetId: string; post_id: string }>({
    user,
    operationKey: "image.generate",
    idempotencyKey: parsed.data.key,
    requireBrand: false,
    request: { operation: "image.generate", post_id: post.id, instruction: description, aspectRatio },
    generate: async ({ image, settings }): Promise<ImageGenerated<ImageResult>> => {
      const result = await image().run({ operation: "image.generate", description, aspectRatio }, settings.model);
      return { data: result, provider: result.provider, promptVersion: IMAGE_PROMPT_VERSION, model: result.model, images: 1 };
    },
    persist: async (admin, generationId, result) => {
      const { assetId } = await storeAiImage(admin, {
        organizationId: org,
        userId: user.id,
        generationId,
        bytes: result.bytes,
        operation: "image.generate",
      });
      const { error } = await admin.from("posts").update({ image_asset_id: assetId }).eq("id", post.id).eq("organization_id", org);
      if (error) throw error;
      return { assetId, post_id: post.id };
    },
  });

  if (!outcome.ok) return { ok: false, error: outcome.message, code: outcome.code };
  revalidatePath(`/redaction/${post.id}`);
  revalidatePath("/studio-photo");
  revalidatePath("/tableau-de-bord");
  return { ok: true, assetId: outcome.result.assetId };
}
