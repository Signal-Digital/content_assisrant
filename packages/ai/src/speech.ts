import { AiError } from "./errors";
import { falPost } from "./fal";

/** Transcription de la bande-son d'une vidéo (sous-titres automatiques). */
export const SPEECH_PROMPT_VERSION = "2026-12-11.1";

export type AudioInput = { bytes: Uint8Array; mime: string };
export type Word = { text: string; start: number; end: number };
export type Cue = { start: number; end: number; text: string };
export type Transcript = { words: Word[]; text: string; language: string | null; provider: string; model: string };

export interface SpeechProvider {
  readonly name: string;
  transcribe(audio: AudioInput, model: string, opts: { languageCode?: string; durationSeconds: number }): Promise<Transcript>;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Regroupe les mots en sous-titres lisibles : une à deux lignes courtes, coupées en fin de phrase,
 * après une pause, ou quand le sous-titre devient trop long à lire.
 */
export function wordsToCues(
  words: Word[],
  { maxChars = 32, maxDuration = 3.2, maxGap = 0.8 }: { maxChars?: number; maxDuration?: number; maxGap?: number } = {},
): Cue[] {
  const cues: Cue[] = [];
  let cur: Cue | null = null;
  let prev: Word | null = null;
  for (const raw of words) {
    const text = raw.text.trim();
    if (!text || !(raw.end >= raw.start)) continue;
    const w = { text, start: raw.start, end: raw.end };
    const breakHere =
      !cur ||
      cur.text.length + 1 + text.length > maxChars ||
      w.end - cur.start > maxDuration ||
      (prev !== null && w.start - prev.end > maxGap) ||
      (prev !== null && /[.!?…]$/.test(prev.text));
    if (breakHere) {
      if (cur) cues.push(cur);
      cur = { start: round(w.start), end: round(w.end), text };
    } else {
      cur!.text += ` ${text}`;
      cur!.end = round(w.end);
    }
    prev = w;
  }
  if (cur) cues.push(cur);
  // Un mot isolé en fin de phrase (« semaine. ») rejoint le sous-titre précédent s'il reste lisible.
  const merged: Cue[] = [];
  for (const c of cues) {
    const prevCue = merged.at(-1);
    if (
      prevCue &&
      !c.text.includes(" ") &&
      c.text.length <= 12 &&
      !/[.!?…]$/.test(prevCue.text) &&
      c.start - prevCue.end <= 0.3 &&
      c.end - prevCue.start <= maxDuration &&
      prevCue.text.length + 1 + c.text.length <= maxChars + 12
    ) {
      prevCue.text += ` ${c.text}`;
      prevCue.end = c.end;
    } else merged.push({ ...c });
  }
  return merged;
}

const toDataUri = (a: AudioInput) => `data:${a.mime};base64,${Buffer.from(a.bytes).toString("base64")}`;

/** Fournisseur réel : ElevenLabs Scribe via fal.ai (son envoyé en ligne, réponse synchrone). */
export class FalSpeechProvider implements SpeechProvider {
  readonly name = "fal";

  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!apiKey) throw new AiError("not_configured", "FAL_KEY manquante");
  }

  async transcribe(audio: AudioInput, model: string, opts: { languageCode?: string; durationSeconds: number }): Promise<Transcript> {
    const json = await falPost<{
      text?: string;
      language_code?: string;
      words?: { text?: string; start?: number; end?: number; type?: string }[];
    }>(
      this.fetchImpl,
      this.apiKey!,
      model,
      {
        audio_url: toDataUri(audio),
        ...(opts.languageCode ? { language_code: opts.languageCode } : {}),
        tag_audio_events: false,
        diarize: false,
      },
      180_000,
    );
    if (!Array.isArray(json.words)) throw new AiError("invalid_output", "aucun mot dans la réponse");
    const words = json.words
      .filter((w) => (w.type ?? "word") === "word" && typeof w.text === "string")
      .map((w) => ({ text: w.text!, start: Number(w.start ?? 0), end: Number(w.end ?? w.start ?? 0) }));
    return { words, text: json.text ?? "", language: json.language_code ?? null, provider: this.name, model };
  }
}

/** Fournisseur factice déclaré (tests automatisés locaux) : une phrase fixe répartie sur la durée. */
export class FakeSpeechProvider implements SpeechProvider {
  readonly name = "test";

  async transcribe(_audio: AudioInput, model: string, opts: { durationSeconds: number }): Promise<Transcript> {
    await new Promise((r) => setTimeout(r, 500));
    const sentence = "Bonjour à tous ! Découvrez notre nouveauté de la semaine. Venez nous voir en boutique.".split(" ");
    const step = Math.max(0.2, Math.min(0.5, opts.durationSeconds / sentence.length));
    const words = sentence.map((text, i) => ({ text, start: round(i * step), end: round(i * step + step * 0.9) }));
    return { words, text: sentence.join(" "), language: "fra", provider: this.name, model };
  }
}
