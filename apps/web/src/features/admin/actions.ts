"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import type { Json } from "@/lib/supabase/database.types";
import { checkAdminAction } from "./auth";
import { auditAdmin } from "./audit";
import { planFormSchema, operationCostSchema, SETTINGS } from "./schemas";

const uuid = z.uuid();

/** Termine une action : message de retour dans l'adresse (affiché par AdminNotice). */
function done(path: string, ok: boolean, message: string): never {
  revalidatePath(path);
  redirect(`${path}?${ok ? "ok" : "erreur"}=${encodeURIComponent(message)}`);
}

async function guard(path: string) {
  const res = await checkAdminAction();
  if (!res.ok) done(path, false, res.error);
  return res.user;
}

// ---------------------------------------------------------------------------
// Entreprises
// ---------------------------------------------------------------------------

export async function adjustCreditsAction(formData: FormData) {
  const orgId = uuid.parse(formData.get("orgId"));
  const path = `/admin/entreprises/${orgId}`;
  const user = await guard(path);
  const parsed = z
    .object({
      amount: z.coerce
        .number()
        .int()
        .min(-100_000)
        .max(100_000)
        .refine((n) => n !== 0, "Nombre de crédits non nul requis."),
      reason: z
        .string()
        .trim()
        .min(3, "Indiquez un motif (3 caractères minimum).")
        .max(300),
      key: z.string().min(8).max(100),
    })
    .safeParse({
      amount: formData.get("amount"),
      reason: formData.get("reason"),
      key: formData.get("key"),
    });
  if (!parsed.success) done(path, false, parsed.error.issues[0]!.message);
  const { amount, reason, key } = parsed.data;
  const { error } = await createAdminClient().rpc("credits_adjust", {
    p_org: orgId,
    p_amount: amount,
    p_actor: user.id,
    p_reason: reason,
    p_idempotency_key: `admin:${key}`,
  });
  if (error) {
    logger.warn({ err: error, orgId }, "admin.adjust_failed");
    done(
      path,
      false,
      error.message.includes("INSUFFICIENT")
        ? "Le solde ne peut pas devenir négatif."
        : "Ajustement refusé.",
    );
  }
  await auditAdmin(
    user,
    "credits.adjust",
    { organizationId: orgId, type: "organization", id: orgId },
    { amount, reason },
  );
  done(path, true, `${amount > 0 ? "+" : ""}${amount} crédits enregistrés.`);
}

export async function assignManualAction(formData: FormData) {
  const orgId = uuid.parse(formData.get("orgId"));
  const path = `/admin/entreprises/${orgId}`;
  const user = await guard(path);
  const plan = z
    .string()
    .regex(/^[a-z0-9_-]{2,40}$/)
    .safeParse(formData.get("plan"));
  const notes =
    String(formData.get("notes") ?? "")
      .trim()
      .slice(0, 1000) || null;
  if (!plan.success) done(path, false, "Offre invalide.");
  const { error } = await createAdminClient().rpc(
    "subscription_assign_manual",
    {
      p_org: orgId,
      p_plan_code: plan.data,
      p_actor: user.id,
      p_notes: notes ?? undefined,
    },
  );
  if (error)
    done(
      path,
      false,
      error.code === "23505"
        ? "Cette entreprise a déjà un abonnement payant en cours."
        : "Attribution refusée.",
    );
  await auditAdmin(
    user,
    "subscription.assign_manual",
    { organizationId: orgId, type: "organization", id: orgId },
    { plan: plan.data, notes },
  );
  done(
    path,
    true,
    "Accès « accompagnement » attribué ; les crédits du mois ont été ajoutés.",
  );
}

export async function endManualAction(formData: FormData) {
  const orgId = uuid.parse(formData.get("orgId"));
  const path = `/admin/entreprises/${orgId}`;
  const user = await guard(path);
  const { error } = await createAdminClient().rpc("subscription_end_manual", {
    p_org: orgId,
  });
  if (error) done(path, false, "Opération refusée.");
  await auditAdmin(user, "subscription.end_manual", {
    organizationId: orgId,
    type: "organization",
    id: orgId,
  });
  done(
    path,
    true,
    "Accès « accompagnement » terminé. Les crédits restants sont conservés.",
  );
}

export async function setOrganizationStatusAction(formData: FormData) {
  const orgId = uuid.parse(formData.get("orgId"));
  const path = `/admin/entreprises/${orgId}`;
  const user = await guard(path);
  const status = z.enum(["active", "suspended"]).parse(formData.get("status"));
  const reason = String(formData.get("reason") ?? "")
    .trim()
    .slice(0, 500);
  if (status === "suspended" && reason.length < 3)
    done(path, false, "Indiquez le motif de la suspension.");
  if (status === "suspended" && orgId === user.organization.id)
    done(path, false, "Vous ne pouvez pas suspendre votre propre entreprise.");
  const { error } = await createAdminClient()
    .from("organizations")
    .update({
      status,
      suspended_reason: status === "suspended" ? reason : null,
    })
    .eq("id", orgId)
    .in("status", ["active", "suspended"]);
  if (error) done(path, false, "Opération refusée.");
  await auditAdmin(
    user,
    status === "suspended" ? "organization.suspend" : "organization.reactivate",
    {
      organizationId: orgId,
      type: "organization",
      id: orgId,
    },
    { reason },
  );
  done(
    path,
    true,
    status === "suspended"
      ? "Entreprise suspendue : l'IA et les modifications sont bloquées."
      : "Entreprise réactivée.",
  );
}

export async function setUserStatusAction(formData: FormData) {
  const orgId = uuid.parse(formData.get("orgId"));
  const userId = uuid.parse(formData.get("userId"));
  const path = `/admin/entreprises/${orgId}`;
  const user = await guard(path);
  const status = z.enum(["active", "suspended"]).parse(formData.get("status"));
  if (userId === user.id)
    done(path, false, "Vous ne pouvez pas suspendre votre propre compte.");
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ status })
    .eq("id", userId);
  if (error) done(path, false, "Opération refusée.");
  await auditAdmin(
    user,
    status === "suspended" ? "user.suspend" : "user.reactivate",
    { organizationId: orgId, type: "user", id: userId },
  );
  done(
    path,
    true,
    status === "suspended"
      ? "Compte suspendu : la personne ne peut plus se connecter à son espace."
      : "Compte réactivé.",
  );
}

// ---------------------------------------------------------------------------
// Équipe (rôles plateforme)
// ---------------------------------------------------------------------------

export async function setPlatformRoleAction(formData: FormData) {
  const path = "/admin/equipe";
  const user = await guard(path);
  const parsed = z
    .object({
      email: z
        .email("Adresse e-mail invalide.")
        .transform((e) => e.toLowerCase()),
      role: z.enum(["user", "support", "admin"]),
    })
    .safeParse({
      email: String(formData.get("email") ?? "").trim(),
      role: formData.get("role"),
    });
  if (!parsed.success) done(path, false, parsed.error.issues[0]!.message);
  const { email, role } = parsed.data;
  if (email === user.email.toLowerCase() && role !== "admin")
    done(
      path,
      false,
      "Vous ne pouvez pas retirer votre propre rôle d'administrateur.",
    );

  const admin = createAdminClient();
  const { data: target, error: findError } = await admin.rpc(
    "admin_user_by_email",
    { p_email: email },
  );
  if (findError) done(path, false, "Recherche impossible.");
  if (!target)
    done(
      path,
      false,
      "Aucun compte avec cette adresse. La personne doit d'abord s'inscrire.",
    );
  const { error } = await admin
    .from("profiles")
    .update({ platform_role: role })
    .eq("id", target);
  if (error) done(path, false, "Opération refusée.");
  await auditAdmin(
    user,
    "user.platform_role",
    { type: "user", id: target },
    { email, role },
  );
  done(
    path,
    true,
    role === "user"
      ? "Accès à l'administration retiré."
      : `Rôle « ${role === "admin" ? "administrateur" : "support"} » attribué.`,
  );
}

// ---------------------------------------------------------------------------
// Offres
// ---------------------------------------------------------------------------

export async function savePlanAction(formData: FormData) {
  const path = "/admin/offres";
  const user = await guard(path);
  const parsed = planFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) done(path, false, parsed.error.issues[0]!.message);
  const { id, highlights, recommended, ...p } = parsed.data;
  const admin = createAdminClient();
  const features = {
    highlights,
    ...(recommended ? { recommended: true } : {}),
  };

  if (id) {
    const { data: before } = await admin
      .from("plans")
      .select("*")
      .eq("id", id)
      .single();
    const { error } = await admin
      .from("plans")
      .update({ ...p, features: features as NonNullable<Json> })
      .eq("id", id);
    if (error)
      done(
        path,
        false,
        error.code === "23505"
          ? "Ce code d'offre existe déjà."
          : "Enregistrement refusé.",
      );
    await auditAdmin(
      user,
      "plan.update",
      { type: "plan", id },
      { before, after: { ...p, features } },
    );
    done(
      path,
      true,
      `Offre « ${p.name} » enregistrée.${before && before.price_cents !== p.price_cents ? " Le nouveau prix s'applique aux nouvelles souscriptions." : ""}`,
    );
  }
  const { data, error } = await admin
    .from("plans")
    .insert({ ...p, features: features as NonNullable<Json> })
    .select("id")
    .single();
  if (error)
    done(
      path,
      false,
      error.code === "23505"
        ? "Ce code d'offre existe déjà."
        : "Création refusée.",
    );
  await auditAdmin(
    user,
    "plan.create",
    { type: "plan", id: data.id },
    { ...p, features },
  );
  done(path, true, `Offre « ${p.name} » créée.`);
}

// ---------------------------------------------------------------------------
// Coûts des opérations et réglages
// ---------------------------------------------------------------------------

export async function saveOperationCostAction(formData: FormData) {
  const path = "/admin/couts";
  const user = await guard(path);
  const parsed = operationCostSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) done(path, false, parsed.error.issues[0]!.message);
  const { operation_key, ...rest } = parsed.data;
  const admin = createAdminClient();
  const { data: before } = await admin
    .from("credit_operation_costs")
    .select("credits, is_active, label")
    .eq("operation_key", operation_key)
    .single();
  const { error } = await admin
    .from("credit_operation_costs")
    .update({ ...rest, updated_by: user.id })
    .eq("operation_key", operation_key);
  if (error) done(path, false, "Enregistrement refusé.");
  await auditAdmin(
    user,
    "operation_cost.update",
    { type: "operation", id: operation_key },
    { before, after: rest },
  );
  done(path, true, `Coût de « ${rest.label} » enregistré.`);
}

export async function saveSettingAction(formData: FormData) {
  const path = "/admin/reglages";
  const user = await guard(path);
  const key = String(formData.get("key") ?? "");
  const def = SETTINGS[key as keyof typeof SETTINGS];
  if (!def) done(path, false, "Réglage inconnu.");
  const parsed = def.schema.safeParse(formData.get("value"));
  if (!parsed.success) done(path, false, parsed.error.issues[0]!.message);
  const admin = createAdminClient();
  const { data: before } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  const { error } = await admin
    .from("platform_settings")
    .update({ value: parsed.data as NonNullable<Json>, updated_by: user.id })
    .eq("key", key);
  if (error) done(path, false, "Enregistrement refusé.");
  await auditAdmin(
    user,
    "setting.update",
    { type: "setting", id: key },
    { before: before?.value, after: parsed.data },
  );
  done(path, true, `Réglage « ${def.label} » enregistré.`);
}
