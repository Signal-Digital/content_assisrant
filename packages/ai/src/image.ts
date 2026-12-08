import { AiError } from "./errors";

/** Opérations d'image proposées dans le Studio photo. */
export const imageOperations = ["image.remove_background", "image.upscale", "image.edit", "image.generate"] as const;
export type ImageOperation = (typeof imageOperations)[number];

export const IMAGE_PROMPT_VERSION = "2026-12-10.1";

export type ImageInput = { bytes: Uint8Array; mime: string };
export type ImageResult = { bytes: Uint8Array; mime: string; provider: string; model: string };

export type ImageRequest =
  | { operation: "image.remove_background"; image: ImageInput }
  | { operation: "image.upscale"; image: ImageInput }
  | { operation: "image.edit"; image: ImageInput; instruction: string; aspectRatio: string }
  | { operation: "image.generate"; description: string; aspectRatio: string };

export interface ImageProvider {
  readonly name: string;
  run(req: ImageRequest, model: string): Promise<ImageResult>;
}

const toDataUri = (img: ImageInput) => `data:${img.mime};base64,${Buffer.from(img.bytes).toString("base64")}`;

/** Consigne envoyée au modèle : instruction du client encadrée, en français. */
export function editPrompt(instruction: string): string {
  return [
    "Retouche photo pour les réseaux sociaux d'une petite entreprise.",
    `Modification demandée : ${instruction.trim()}`,
    "Conserver le sujet principal, son identité et son réalisme ; ne pas ajouter de texte ni de logo.",
  ].join("\n");
}

export function generatePrompt(description: string): string {
  return [
    `Photo réaliste et soignée pour les réseaux sociaux d'une petite entreprise : ${description.trim()}`,
    "Lumière naturelle, composition aérée. Aucun texte, aucun logo, aucune marque existante.",
  ].join("\n");
}

/** Fournisseur réel : fal.ai (appels synchrones, image renvoyée directement dans la réponse). */
export class FalImageProvider implements ImageProvider {
  readonly name = "fal";

  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!apiKey) throw new AiError("not_configured", "FAL_KEY manquante");
  }

  private body(req: ImageRequest): Record<string, unknown> {
    const common = { sync_mode: true };
    switch (req.operation) {
      case "image.remove_background":
      case "image.upscale":
        return { ...common, image_url: toDataUri(req.image) };
      case "image.edit":
        return {
          ...common,
          prompt: editPrompt(req.instruction),
          image_urls: [toDataUri(req.image)],
          aspect_ratio: req.aspectRatio,
          resolution: "1K",
          output_format: "jpeg",
          num_images: 1,
        };
      case "image.generate":
        return {
          ...common,
          prompt: generatePrompt(req.description),
          aspect_ratio: req.aspectRatio,
          resolution: "1K",
          output_format: "jpeg",
          num_images: 1,
        };
    }
  }

  async run(req: ImageRequest, model: string): Promise<ImageResult> {
    let res: Response;
    try {
      res = await this.fetchImpl(`https://fal.run/${model}`, {
        method: "POST",
        headers: { Authorization: `Key ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(this.body(req)),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      throw new AiError("unavailable", e instanceof Error ? e.message : String(e));
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 500);
      if (res.status === 401 || res.status === 403) throw new AiError("auth", detail);
      if (res.status === 429) throw new AiError("rate_limited", detail);
      if (res.status === 422 || res.status === 400) {
        // Refus de contenu par le modèle (sécurité) ou paramètre rejeté.
        throw new AiError(/content|safety|nsfw|policy/i.test(detail) ? "refused" : "bad_request", detail);
      }
      if (res.status >= 500) throw new AiError("overloaded", `${res.status} ${detail}`);
      throw new AiError("unavailable", `${res.status} ${detail}`);
    }
    const json = (await res.json()) as { image?: { url?: string }; images?: { url?: string }[]; has_nsfw_concepts?: boolean[] };
    if (json.has_nsfw_concepts?.some(Boolean)) throw new AiError("refused", "contenu refusé");
    const url = json.image?.url ?? json.images?.[0]?.url;
    const parsed = url ? parseDataUri(url) : null;
    if (!parsed) throw new AiError("invalid_output", "aucune image dans la réponse");
    return { ...parsed, provider: this.name, model };
  }
}

export function parseDataUri(uri: string): { bytes: Uint8Array; mime: string } | null {
  const m = /^data:([\w/+.-]+);base64,([\s\S]+)$/.exec(uri);
  if (!m) return null;
  return { mime: m[1]!, bytes: new Uint8Array(Buffer.from(m[2]!, "base64")) };
}

/**
 * FOURNISSEUR DE TEST — n'appelle aucune IA : renvoie l'image d'entrée telle quelle
 * (ou une image unie pour la création). Réservé aux tests automatisés locaux.
 * Une instruction ou description contenant « [échec] » simule une panne.
 */
export class FakeImageProvider implements ImageProvider {
  readonly name = "test";

  constructor(private readonly placeholder: ImageInput) {}

  async run(req: ImageRequest, model: string): Promise<ImageResult> {
    await new Promise((r) => setTimeout(r, 1000));
    const text = req.operation === "image.edit" ? req.instruction : req.operation === "image.generate" ? req.description : "";
    if (text.includes("[échec]")) throw new AiError("unavailable", "panne simulée");
    const img = req.operation === "image.generate" ? this.placeholder : req.image;
    return { bytes: img.bytes, mime: img.mime, provider: this.name, model };
  }
}
