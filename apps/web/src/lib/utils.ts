export { cn } from "cn"

/**
 * Entoure une citation de guillemets français, sans les doubler
 * si le texte (souvent écrit par l'IA) en contient déjà.
 */
export function quoteFr(text: string): string {
  const t = text.trim();
  if (/^[«"“]/.test(t)) return t;
  return `« ${t} »`;
}
