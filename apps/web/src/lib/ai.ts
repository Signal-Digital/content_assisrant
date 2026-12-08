import "server-only";
import {
  AnthropicProvider,
  FakeImageProvider,
  FakeProvider,
  FakeSpeechProvider,
  FalImageProvider,
  FalSpeechProvider,
  type ImageProvider,
  type SpeechProvider,
  type TextProvider,
} from "@content-assistant/ai";
import { readFileSync } from "node:fs";
import path from "node:path";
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

/**
 * Fournisseur d'images (Studio photo) : fal.ai en ligne ; fournisseur factice déclaré pour les
 * tests automatisés locaux (E2E_FAKE_AI=1), refusé sur Vercel.
 */
export function getImageProvider(): ImageProvider {
  const env = serverEnv();
  if (env.E2E_FAKE_AI === "1") {
    if (process.env.VERCEL) throw new Error("E2E_FAKE_AI est interdit en ligne.");
    const placeholder = readFileSync(path.join(process.cwd(), "e2e/fixtures/photo-paysage.jpg"));
    return new FakeImageProvider({ bytes: new Uint8Array(placeholder), mime: "image/jpeg" });
  }
  return new FalImageProvider(env.FAL_KEY);
}

/** Fournisseur de transcription (sous-titres) : fal.ai en ligne ; factice en tests locaux. */
export function getSpeechProvider(): SpeechProvider {
  const env = serverEnv();
  if (env.E2E_FAKE_AI === "1") {
    if (process.env.VERCEL) throw new Error("E2E_FAKE_AI est interdit en ligne.");
    return new FakeSpeechProvider();
  }
  return new FalSpeechProvider(env.FAL_KEY);
}
