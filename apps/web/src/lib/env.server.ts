import "server-only";
import { z } from "zod";

/**
 * Variables secrètes : uniquement côté serveur.
 * Toutes optionnelles à ce stade ; chaque module vérifie la présence de ce dont il a besoin
 * via requireServerEnv() et renvoie une erreur claire si la clé manque.
 */
const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= serverEnvSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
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
