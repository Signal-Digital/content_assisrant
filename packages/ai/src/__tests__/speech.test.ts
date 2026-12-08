import { describe, expect, it, vi } from "vitest";
import { FakeSpeechProvider, FalSpeechProvider, wordsToCues } from "../speech";

const w = (text: string, start: number, end: number) => ({ text, start, end });

describe("wordsToCues", () => {
  it("coupe en fin de phrase", () => {
    const cues = wordsToCues([w("Bonjour", 0, 0.4), w("à", 0.45, 0.5), w("tous.", 0.55, 0.9), w("Venez", 1, 1.3)]);
    expect(cues).toEqual([
      { start: 0, end: 0.9, text: "Bonjour à tous." },
      { start: 1, end: 1.3, text: "Venez" },
    ]);
  });

  it("limite la longueur et la durée d'un sous-titre", () => {
    const words = "une phrase assez longue qui doit être découpée en plusieurs sous-titres lisibles".split(" ").map((t, i) => w(t, i * 0.3, i * 0.3 + 0.25));
    const cues = wordsToCues(words, { maxChars: 20 });
    expect(cues.length).toBeGreaterThan(2);
    // Tolérance : un mot isolé de fin de phrase peut rejoindre le sous-titre précédent.
    for (const c of cues) expect(c.text.length).toBeLessThanOrEqual(32);
    const slow = wordsToCues([w("a", 0, 1), w("b", 1, 2), w("c", 2, 3.5)], { maxDuration: 3 });
    expect(slow.map((c) => c.text)).toEqual(["a b", "c"]);
  });

  it("rattache un mot isolé de fin de phrase au sous-titre précédent", () => {
    const words = "Découvrez notre nouveauté de la semaine.".split(" ").map((t, i) => w(t, i * 0.3, i * 0.3 + 0.25));
    expect(wordsToCues(words, { maxChars: 32 }).map((c) => c.text)).toEqual(["Découvrez notre nouveauté de la semaine."]);
  });

  it("coupe après une pause et ignore les mots vides", () => {
    const cues = wordsToCues([w("Oui", 0, 0.3), w(" ", 0.3, 0.4), w("non", 2, 2.3)]);
    expect(cues.map((c) => c.text)).toEqual(["Oui", "non"]);
  });
});

describe("FalSpeechProvider", () => {
  it("envoie le son en ligne avec la langue et ne garde que les mots", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          text: "Bonjour à tous.",
          language_code: "fra",
          words: [
            { text: "Bonjour", start: 0.02, end: 0.34, type: "word" },
            { text: " ", start: 0.34, end: 0.4, type: "spacing" },
            { text: "à", start: 0.4, end: 0.46, type: "word" },
          ],
        }),
        { status: 200 },
      ),
    );
    const p = new FalSpeechProvider("k", fetchMock as unknown as typeof fetch);
    const out = await p.transcribe({ bytes: new Uint8Array([1, 2]), mime: "audio/mp4" }, "fal-ai/elevenlabs/speech-to-text", {
      languageCode: "fra",
      durationSeconds: 2,
    });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toMatchObject({ audio_url: "data:audio/mp4;base64,AQI=", language_code: "fra", diarize: false });
    expect(out.words).toEqual([w("Bonjour", 0.02, 0.34), w("à", 0.4, 0.46)]);
    expect(out).toMatchObject({ language: "fra", provider: "fal" });
  });

  it("le fournisseur factice reste dans la durée de la vidéo", async () => {
    const out = await new FakeSpeechProvider().transcribe({ bytes: new Uint8Array(), mime: "audio/mp4" }, "m", { durationSeconds: 4 });
    expect(out.words.at(-1)!.end).toBeLessThanOrEqual(4);
  });
});
