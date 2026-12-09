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
  cached ??= parseServerEnv();
  return cached;
}

/**
 * Une variable invalide est ignorée (traitée comme absente) au lieu de faire planter tout le
 * serveur : seul le module qui en dépend échoue. Son nom (jamais sa valeur) est signalé.
 */
function parseServerEnv(): ServerEnv {
  const raw: Record<string, string | undefined> = {};
  for (const key of Object.keys(serverEnvSchema.shape)) raw[key] = process.env[key] || undefined;
  const result = serverEnvSchema.safeParse(raw);
  if (result.success) return result.data;
  const invalid = new Set(result.error.issues.map((i) => String(i.path[0])));
  for (const key of invalid) {
    console.error(`[env] Variable d'environnement serveur invalide, ignorée : ${key}`);
    raw[key] = undefined;
  }
  return serverEnvSchema.parse(raw);
}

export function requireServerEnv<K extends keyof ServerEnv>(key: K): NonNullable<ServerEnv[K]> {
  const value = serverEnv()[key];
  if (value === undefined || value === null || value === "") {
    throw new Error(`Variable d'environnement serveur manquante : ${String(key)}`);
  }
  return value as NonNullable<ServerEnv[K]>;
}
