import "server-only";
import { AnthropicProvider, FakeProvider, type TextProvider } from "@content-assistant/ai";
import { serverEnv } from "@/lib/env.server";

/**
 * Fournisseur de texte utilisé par le site.
 * - En ligne (Vercel) : toujours l'API Claude réelle.
 * - Tests automatisés locaux : fournisseur factice déclaré, activé par E2E_FAKE_AI=1.
 *   Il est refusé dès que le code tourne sur Vercel, pour qu'aucun client ne reçoive de faux textes.
 */
export function getTextProvider(): TextProvider {
  const env = serverEnv();
  if (env.E2E_FAKE_AI === "1") {
    if (process.env.VERCEL) throw new Error("E2E_FAKE_AI est interdit en ligne.");
    return new FakeProvider();
  }
  return new AnthropicProvider(env.ANTHROPIC_API_KEY);
}
