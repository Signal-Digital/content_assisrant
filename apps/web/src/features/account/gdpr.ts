import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, stripeConfigured } from "@/lib/stripe";
import { logger } from "@/lib/logger";
import type { CurrentUser } from "@/lib/auth";
import { LIVE_STATUSES } from "@/features/billing/constants";

type Admin = ReturnType<typeof createAdminClient>;

export const BUCKETS = ["brand", "photos", "videos"] as const;
/** Délai avant suppression définitive des fichiers mis à la corbeille. */
export const TRASH_RETENTION_DAYS = 30;

export const emailHash = (email: string) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);

/** Tous les fichiers d'un dossier (et de ses sous-dossiers) dans un espace de stockage. */
async function listFiles(admin: Admin, bucket: string, prefix: string): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const entry of data ?? []) {
      const path = `${prefix}/${entry.name}`;
      // Un dossier n'a pas d'identifiant : on descend dedans.
      if (entry.id === null) files.push(...(await listFiles(admin, bucket, path)));
      else files.push(path);
    }
    if (!data || data.length < 1000) return files;
  }
}

async function removeFiles(admin: Admin, bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 500) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 500));
    if (error) throw error;
  }
}

/** Export : toutes les données de la personne et, si elle gère l'entreprise, celles de l'entreprise. */
export async function buildExport(user: CurrentUser) {
  const admin = createAdminClient();
  const org = user.organization;
  const manages = !!org && (org.role === "owner" || org.role === "admin");
  const [{ data: profile }, { data: memberships }] = await Promise.all([
    admin.from("profiles").select("full_name, locale, created_at, updated_at").eq("id", user.id).single(),
    admin
      .from("organization_members")
      .select("role, created_at, organization:organizations (name)")
      .eq("user_id", user.id),
  ]);

  let company: Record<string, unknown> | null = null;
  if (org && manages) {
    const [orgRow, brand, subs, credits, ideas, posts, media, photos, videos, generations] = await Promise.all([
      admin.from("organizations").select("name, status, access_mode, created_at").eq("id", org.id).single(),
      admin.from("brand_profiles").select("*").eq("organization_id", org.id).maybeSingle(),
      admin
        .from("subscriptions")
        .select("source, status, current_period_start, current_period_end, cancel_at_period_end, created_at, plan:plans (name)")
        .eq("organization_id", org.id),
      admin
        .from("credit_transactions")
        .select("created_at, type, amount, balance_after, reason, operation_key")
        .eq("organization_id", org.id)
        .order("created_at"),
      admin.from("content_ideas").select("*").eq("organization_id", org.id),
      admin.from("posts").select("*").eq("organization_id", org.id),
      admin.from("media_assets").select("*").eq("organization_id", org.id),
      admin.from("photo_projects").select("*").eq("organization_id", org.id),
      admin.from("video_projects").select("*").eq("organization_id", org.id),
      admin
        .from("ai_generations")
        .select("created_at, operation_key, status, model, credits_charged")
        .eq("organization_id", org.id)
        .order("created_at"),
    ]);
    // Liens de téléchargement des fichiers, valables 7 jours.
    const files: { bucket: string; path: string; url: string | null }[] = [];
    for (const bucket of BUCKETS) {
      const paths = await listFiles(admin, bucket, org.id);
      if (!paths.length) continue;
      const { data: signed } = await admin.storage.from(bucket).createSignedUrls(paths, 7 * 24 * 3600);
      for (const s of signed ?? []) files.push({ bucket, path: s.path ?? "", url: s.signedUrl ?? null });
    }
    company = {
      entreprise: orgRow.data,
      identite_de_marque: brand.data,
      abonnements: subs.data,
      historique_des_credits: credits.data,
      idees: ideas.data,
      publications: posts.data,
      medias: media.data,
      visuels: photos.data,
      montages_video: videos.data,
      utilisation_de_l_ia: generations.data,
      fichiers: files,
    };
  }

  return {
    format: "Export Brio — données personnelles (RGPD, article 20)",
    genere_le: new Date().toISOString(),
    compte: { email: user.email, ...profile },
    entreprises: memberships,
    donnees_de_l_entreprise:
      company ??
      (org ? "Réservées au propriétaire et aux administrateurs de l'entreprise." : "Aucune entreprise."),
    remarques: [
      "Les liens « fichiers » permettent de télécharger vos photos, vidéos et logo pendant 7 jours.",
      "Les factures restent disponibles dans Stripe (obligation comptable de 10 ans).",
    ],
  };
}

export type DeletionBlock = { reason: string };

/** Vérifie qu'un compte peut être supprimé sans toucher aux données d'autres personnes. */
export async function deletionBlocker(user: CurrentUser): Promise<DeletionBlock | null> {
  if (user.platformRole !== "user")
    return { reason: "Un compte de l'équipe Brio ne se supprime pas ici : retirez d'abord son rôle dans l'administration." };
  if (user.organization?.role === "owner") {
    const admin = createAdminClient();
    const { count } = await admin
      .from("organization_members")
      .select("user_id", { count: "exact", head: true })
      .eq("organization_id", user.organization.id);
    if ((count ?? 0) > 1)
      return { reason: "D'autres personnes utilisent votre entreprise : contactez-nous pour transférer ou fermer l'entreprise." };
  }
  return null;
}

/**
 * Suppression définitive : abonnement Stripe arrêté, fichiers effacés, entreprise (si la
 * personne en est propriétaire) puis compte supprimés. Les factures restent chez Stripe.
 */
export async function deleteAccount(user: CurrentUser): Promise<{ files: number; organizationDeleted: boolean }> {
  const admin = createAdminClient();
  const org = user.organization?.role === "owner" ? user.organization : null;
  let files = 0;

  if (org) {
    const { data: subs } = await admin
      .from("subscriptions")
      .select("stripe_subscription_id, status")
      .eq("organization_id", org.id)
      .not("stripe_subscription_id", "is", null);
    const live = (subs ?? []).filter((s) => (LIVE_STATUSES as readonly string[]).includes(s.status));
    if (live.length) {
      if (!stripeConfigured()) throw new Error("stripe_not_configured");
      for (const s of live) {
        try {
          await getStripe().subscriptions.cancel(s.stripe_subscription_id!, { prorate: false });
        } catch (err) {
          // Déjà résilié chez Stripe : rien à faire.
          if ((err as { code?: string }).code !== "resource_missing") throw err;
        }
      }
    }
    for (const bucket of BUCKETS) {
      const paths = await listFiles(admin, bucket, org.id);
      await removeFiles(admin, bucket, paths);
      files += paths.length;
    }
    const { error } = await admin.from("organizations").delete().eq("id", org.id);
    if (error) throw error;
  }

  await admin.from("data_requests").insert({
    type: "deletion",
    organization_id: null,
    email_hash: emailHash(user.email),
    details: { organization_deleted: !!org, files },
    completed_at: new Date().toISOString(),
  });
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw error;
  logger.info({ organizationDeleted: !!org, files }, "gdpr.account_deleted");
  return { files, organizationDeleted: !!org };
}

/** Corbeille : efface les fichiers supprimés depuis plus de 30 jours, puis leurs fiches. */
export async function purgeTrash(): Promise<{ media: number; projects: number }> {
  const admin = createAdminClient();
  let media = 0;
  for (;;) {
    const { data, error } = await admin.rpc("media_purge_candidates", {
      p_days: TRASH_RETENTION_DAYS,
      p_limit: 200,
    });
    if (error) throw error;
    if (!data?.length) break;
    const byBucket = new Map<string, string[]>();
    for (const m of data) {
      const list = byBucket.get(m.bucket) ?? [];
      list.push(m.storage_path, ...(m.thumbnail_path ? [m.thumbnail_path] : []));
      byBucket.set(m.bucket, list);
    }
    for (const [bucket, paths] of byBucket) await removeFiles(admin, bucket, paths);
    const { error: delError } = await admin
      .from("media_assets")
      .delete()
      .in(
        "id",
        data.map((m) => m.id),
      );
    if (delError) throw delError;
    media += data.length;
    if (data.length < 200) break;
  }
  const cutoff = new Date(Date.now() - TRASH_RETENTION_DAYS * 86_400_000).toISOString();
  const { data: projects, error } = await admin
    .from("photo_projects")
    .delete()
    .lt("deleted_at", cutoff)
    .select("id");
  if (error) throw error;
  logger.info({ media, projects: projects?.length ?? 0 }, "gdpr.trash_purged");
  return { media, projects: projects?.length ?? 0 };
}
