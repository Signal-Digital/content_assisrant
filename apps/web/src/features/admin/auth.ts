import "server-only";
import { redirect } from "next/navigation";
import { getAuthClaims, requireUser, type CurrentUser } from "@/lib/auth";

export type StaffUser = CurrentUser & {
  organization: NonNullable<CurrentUser["organization"]>;
  platformRole: "admin" | "support";
};

export const isStaff = (role: string) => role === "admin" || role === "support";

/**
 * Accès à l'administration : rôle plateforme (admin ou support) ET session
 * en double authentification (aal2). Le support consulte ; seul l'admin modifie.
 * Sans double authentification, redirection vers la page de sécurité.
 */
export async function requireStaff(
  opts: { write?: boolean } = {},
): Promise<StaffUser> {
  const user = await requireUser();
  if (!isStaff(user.platformRole)) redirect("/tableau-de-bord");
  const claims = await getAuthClaims();
  if (claims?.aal !== "aal2") redirect("/admin/securite");
  if (opts.write && user.platformRole !== "admin")
    redirect("/admin?erreur=lecture-seule");
  return user as StaffUser;
}

/** Variante pour les actions serveur : renvoie une erreur au lieu de rediriger. */
export async function checkAdminAction(): Promise<
  { ok: true; user: StaffUser } | { ok: false; error: string }
> {
  const user = await requireUser();
  const claims = await getAuthClaims();
  if (user.platformRole !== "admin")
    return { ok: false, error: "Action réservée aux administrateurs." };
  if (claims?.aal !== "aal2")
    return {
      ok: false,
      error: "Confirmez d'abord votre identité (double authentification).",
    };
  return { ok: true, user: user as StaffUser };
}
