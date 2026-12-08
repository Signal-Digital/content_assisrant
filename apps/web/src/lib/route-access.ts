/** Règles d'accès par chemin, utilisées par le proxy (vérification « optimiste »). */

const PROTECTED_PREFIXES = [
  "/tableau-de-bord",
  "/idees",
  "/redaction",
  "/studio-photo",
  "/studio-video",
  "/bibliotheque",
  "/entreprise",
  "/abonnement",
  "/parametres",
  "/bienvenue",
  "/admin",
];

/** Pages réservées aux visiteurs non connectés. */
const GUEST_ONLY = ["/connexion", "/inscription"];

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => matches(pathname, p));
}

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY.some((p) => matches(pathname, p));
}
