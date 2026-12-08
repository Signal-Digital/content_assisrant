"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { authErrorMessage } from "@/features/auth/errors";
import { fieldErrorsOf, passwordSchema, type FormState } from "@/features/auth/schemas";

const profileSchema = z.object({
  full_name: z.string().trim().min(1, "Indiquez votre nom.").max(120, "120 caractères maximum."),
});

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({ full_name: formData.get("full_name") ?? "" });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) {
    logger.error({ err: error, userId: user.id }, "account.profile_update_failed");
    return { error: "L'enregistrement a échoué. Veuillez réessayer." };
  }
  revalidatePath("/", "layout");
  return { success: "Vos informations sont enregistrées." };
}

const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Saisissez votre mot de passe actuel."), password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Les deux mots de passe ne correspondent pas." });

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword") ?? "",
    password: formData.get("password") ?? "",
    confirmPassword: formData.get("confirmPassword") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  // Vérifie le mot de passe actuel avant tout changement.
  const { error: verifyError } = await supabase.auth.signInWithPassword({ email: user.email, password: parsed.data.currentPassword });
  if (verifyError) {
    return { fieldErrors: { currentPassword: ["Mot de passe actuel incorrect."] } };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logger.warn({ code: error.code, userId: user.id }, "account.password_change_failed");
    return { error: authErrorMessage(error) };
  }
  logger.info({ userId: user.id }, "account.password_changed");
  return { success: "Votre mot de passe a été modifié." };
}

const deleteAccountSchema = z.object({
  password: z.string().min(1, "Saisissez votre mot de passe."),
  confirmation: z
    .string()
    .trim()
    .refine((v) => v.toUpperCase() === "SUPPRIMER", "Tapez SUPPRIMER pour confirmer."),
});

/** Droit à l'effacement (RGPD, art. 17) : suppression immédiate et définitive. */
export async function deleteAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = deleteAccountSchema.safeParse({
    password: formData.get("password") ?? "",
    confirmation: formData.get("confirmation") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  const { deleteAccount, deletionBlocker } = await import("./gdpr");
  const blocked = await deletionBlocker(user);
  if (blocked) return { error: blocked.reason };

  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.signInWithPassword({ email: user.email, password: parsed.data.password });
  if (verifyError) return { fieldErrors: { password: ["Mot de passe incorrect."] } };

  try {
    await deleteAccount(user);
  } catch (err) {
    logger.error({ err, userId: user.id }, "gdpr.delete_failed");
    return {
      error:
        (err as Error).message === "stripe_not_configured"
          ? "Votre abonnement n'a pas pu être arrêté automatiquement. Contactez-nous : rien n'a été supprimé."
          : "La suppression n'a pas pu aller jusqu'au bout. Contactez-nous pour la terminer.",
    };
  }
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/compte-supprime");
}
