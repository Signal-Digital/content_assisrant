import "server-only";
import { createAdminClient } from "./admin";

/**
 * Vérifie le mot de passe d'un utilisateur déjà connecté (avant une action sensible),
 * sans captcha : la clé secrète du serveur en est dispensée par Supabase Auth.
 * La session créée pour la vérification est aussitôt fermée (les autres restent ouvertes).
 */
export async function verifyPassword(email: string, password: string): Promise<boolean> {
  const client = createAdminClient(); // client neuf : la session ne fuit nulle part ailleurs
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) return false;
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  return true;
}
