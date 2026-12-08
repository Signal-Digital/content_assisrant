"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import type { FormState } from "@/features/auth/schemas";
import { fieldErrorsOf } from "@/features/auth/schemas";
import { brandSections, isValidLogoPath, parseBrandSection, type BrandSection } from "./schemas";

const READ_ONLY_MESSAGE =
  "Vous n'avez pas les droits pour modifier ce profil (seuls le propriétaire et les administrateurs le peuvent).";

/**
 * Enregistre une section du profil de marque.
 * mode « wizard » : passe à l'étape suivante de l'assistant d'accueil.
 */
export async function saveBrandSectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!canEditOrganization(user)) return { error: READ_ONLY_MESSAGE };

  const section = formData.get("section") as BrandSection;
  if (!brandSections.includes(section)) return { error: "Section inconnue." };

  const parsed = parseBrandSection(section, formData);
  if (!parsed.success) {
    // Les erreurs des couleurs sont imbriquées : on les remonte à plat.
    const fe = fieldErrorsOf(parsed.error) ?? {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "colors" && issue.path[1]) fe[`color_${String(issue.path[1])}`] = [issue.message];
    }
    return { fieldErrors: fe, error: "Certaines informations sont à corriger." };
  }

  const mode = formData.get("mode");
  const isLastStep = mode === "wizard" && section === "identite";
  const update = { ...parsed.data, ...(isLastStep ? { onboarding_completed_at: new Date().toISOString() } : {}) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brand_profiles")
    .update(update)
    .eq("organization_id", user.organization.id)
    .select("organization_id");

  if (error || !data?.length) {
    logger.error({ err: error, orgId: user.organization.id, section }, "brand.save_failed");
    return { error: "L'enregistrement a échoué. Veuillez réessayer." };
  }

  revalidatePath("/", "layout");

  if (mode === "wizard") {
    const index = brandSections.indexOf(section);
    redirect(isLastStep ? "/tableau-de-bord?bienvenue=1" : `/bienvenue?etape=${index + 2}`);
  }
  return { success: "Modifications enregistrées." };
}

/** Enregistre le chemin du logo après dépôt direct dans le stockage (depuis le navigateur). */
export async function setLogoAction(path: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!canEditOrganization(user)) return { ok: false, error: READ_ONLY_MESSAGE };
  if (!isValidLogoPath(path, user.organization.id)) return { ok: false, error: "Fichier de logo invalide." };

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("brand_profiles")
    .select("logo_path")
    .eq("organization_id", user.organization.id)
    .single();

  const { error } = await supabase.from("brand_profiles").update({ logo_path: path }).eq("organization_id", user.organization.id);
  if (error) {
    logger.error({ err: error, orgId: user.organization.id }, "brand.logo_save_failed");
    return { ok: false, error: "L'enregistrement du logo a échoué." };
  }

  // Supprime l'ancien logo pour ne pas accumuler de fichiers.
  if (current?.logo_path && current.logo_path !== path) {
    await supabase.storage.from("brand").remove([current.logo_path]);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeLogoAction(): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!canEditOrganization(user)) return { ok: false, error: READ_ONLY_MESSAGE };

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("brand_profiles")
    .select("logo_path")
    .eq("organization_id", user.organization.id)
    .single();
  const { error } = await supabase.from("brand_profiles").update({ logo_path: null }).eq("organization_id", user.organization.id);
  if (error) return { ok: false, error: "La suppression a échoué." };
  if (current?.logo_path) await supabase.storage.from("brand").remove([current.logo_path]);
  revalidatePath("/", "layout");
  return { ok: true };
}
