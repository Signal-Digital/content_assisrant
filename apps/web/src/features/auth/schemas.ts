import { z } from "zod";

export const emailSchema = z
  .string({ error: "Adresse e-mail requise." })
  .trim()
  .toLowerCase()
  .min(1, "Adresse e-mail requise.")
  .pipe(z.email("Adresse e-mail invalide."));

export const passwordSchema = z
  .string({ error: "Mot de passe requis." })
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .max(72, "Le mot de passe ne doit pas dépasser 72 caractères.")
  .regex(/[a-zA-Z]/, "Le mot de passe doit contenir au moins une lettre.")
  .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre.");

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Indiquez votre nom.").max(120, "Nom trop long."),
  companyName: z.string().trim().min(1, "Indiquez le nom de votre entreprise.").max(120, "Nom trop long."),
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal("on", { error: "Vous devez accepter les conditions d'utilisation." }),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Mot de passe requis."),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les deux mots de passe ne correspondent pas.",
  });

/** État renvoyé par les formulaires (useActionState). */
export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};

export function fieldErrorsOf(error: z.ZodError): FormState["fieldErrors"] {
  return z.flattenError(error).fieldErrors as FormState["fieldErrors"];
}
