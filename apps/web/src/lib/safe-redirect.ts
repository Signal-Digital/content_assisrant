/**
 * N'autorise que les chemins internes (« /… ») pour éviter les redirections
 * vers un site externe (redirection ouverte).
 */
export function safeNextPath(next: unknown, fallback = "/tableau-de-bord"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(next)) return fallback;
  return next;
}
