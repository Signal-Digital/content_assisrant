"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { safeNextPath } from "@/lib/safe-redirect";
import { authErrorMessage } from "./errors";
import {
  fieldErrorsOf,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type FormState,
} from "./schemas";

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/** Jeton Turnstile (anti-robot), vérifié par Supabase Auth quand le captcha est activé. */
function captchaToken(formData: FormData): string | undefined {
  return str(formData, "cf-turnstile-response") || undefined;
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { fullName: str(formData, "fullName"), companyName: str(formData, "companyName"), email: str(formData, "email") };
  const parsed = signUpSchema.safeParse({ ...values, password: str(formData, "password"), acceptTerms: formData.get("acceptTerms") ?? undefined });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName, company_name: parsed.data.companyName },
      emailRedirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/bienvenue`,
      captchaToken: captchaToken(formData),
    },
  });

  if (error) {
    logger.warn({ code: error.code, status: error.status }, "auth.signup_failed");
    return { error: authErrorMessage(error), values };
  }
  logger.info({ userId: data.user?.id }, "auth.signup");

  // Si la confirmation d'e-mail est désactivée, la session est déjà ouverte.
  if (data.session) redirect("/bienvenue");
  redirect("/verifier-email");
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = signInSchema.safeParse({ ...values, password: str(formData, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    ...parsed.data,
    options: { captchaToken: captchaToken(formData) },
  });
  if (error) {
    logger.warn({ code: error.code, status: error.status }, "auth.signin_failed");
    return { error: authErrorMessage(error), values };
  }
  logger.info({ userId: data.user.id }, "auth.signin");
  redirect(safeNextPath(formData.get("next")));
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/reinitialiser-mot-de-passe`,
    captchaToken: captchaToken(formData),
  });

  if (error) {
    logger.warn({ code: error.code, status: error.status }, "auth.reset_request_failed");
    // On ne révèle jamais si l'adresse existe : seules la limitation de débit et l'anti-robot sont signalés.
    if (error.status === 429 || error.code?.startsWith("over_") || error.code === "captcha_failed") return { error: authErrorMessage(error), values };
  }
  return {
    success:
      "Si un compte existe avec cette adresse, vous allez recevoir un e-mail contenant un lien pour choisir un nouveau mot de passe.",
  };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: str(formData, "password"),
    confirmPassword: str(formData, "confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    return { error: "Le lien a expiré. Refaites une demande de réinitialisation." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logger.warn({ code: error.code, status: error.status }, "auth.password_update_failed");
    return { error: authErrorMessage(error) };
  }
  logger.info({ userId: claims.claims.sub }, "auth.password_updated");
  redirect("/tableau-de-bord?mot-de-passe=modifie");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
