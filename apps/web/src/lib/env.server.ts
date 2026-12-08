import "server-only";
import { z } from "zod";

/**
 * Variables secrètes : uniquement côté serveur.
 * Toutes optionnelles à ce stade ; chaque module vérifie la présence de ce dont il a besoin
 * via requireServerEnv() et renvoie une erreur claire si la clé manque.
 */
const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  ANTHROPIC_API_KEY: z.string().min(20).optional(),
  FAL_KEY: z.string().min(20).optional(),
  STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_/, "STRIPE_SECRET_KEY invalide").optional(),
  STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/, "STRIPE_WEBHOOK_SECRET invalide").optional(),
  // Tâches planifiées (Vercel Cron) : Vercel l'envoie en « Authorization: Bearer … ».
  CRON_SECRET: z.string().min(24, "CRON_SECRET trop court (24 caractères minimum)").optional(),
  // Tests de bout en bout uniquement : fournisseur IA factice (refusé sur Vercel).
  E2E_FAKE_AI: z.enum(["0", "1"]).default("0"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= serverEnvSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || undefined,
    FAL_KEY: process.env.FAL_KEY || undefined,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || undefined,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || undefined,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
    E2E_FAKE_AI: process.env.E2E_FAKE_AI || undefined,
    LOG_LEVEL: process.env.LOG_LEVEL || undefined,
  });
  return cached;
}

export function requireServerEnv<K extends keyof ServerEnv>(key: K): NonNullable<ServerEnv[K]> {
  const value = serverEnv()[key];
  if (value === undefined || value === null || value === "") {
    throw new Error(`Variable d'environnement serveur manquante : ${String(key)}`);
  }
  return value as NonNullable<ServerEnv[K]>;
}
