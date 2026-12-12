import { z } from "zod";
import { contentFormats, marketingGoals, socialPlatforms } from "@content-assistant/shared";

/** Champ facultatif d'une liste déroulante : chaîne vide = « au choix de l'IA ». */
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), z.enum(values).optional());

const idempotencyKey = z.uuid({ message: "Formulaire expiré, rechargez la page." });

export const ideasFormSchema = z.object({
  idempotency_key: idempotencyKey,
  platform: optionalEnum(socialPlatforms),
  objective: optionalEnum(marketingGoals),
  theme: z
    .string()
    .trim()
    .max(300, "300 caractères maximum.")
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export const postLengthValues = ["court", "moyen", "long"] as const;

export const postFormSchema = z.object({
  idempotency_key: idempotencyKey,
  platform: z.enum(socialPlatforms, { message: "Choisissez un réseau." }),
  format: optionalEnum(contentFormats),
  objective: optionalEnum(marketingGoals),
  length: z.enum(postLengthValues).default("moyen"),
  subject: z
    .string()
    .trim()
    .min(10, "Décrivez le sujet en quelques mots (10 caractères minimum).")
    .max(1500, "1 500 caractères maximum."),
  idea_id: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.uuid().optional()),
  /** Case « Créer aussi une image » : l'image est créée juste après, sur la page de la publication. */
  with_image: z.preprocess((v) => v === "on", z.boolean()),
  /** Jour choisi dans le calendrier (AAAA-MM-JJ) : la publication y est planifiée. */
  scheduled_date: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ),
});

/** Demande d'image d'illustration pour une publication existante. */
export const postImageSchema = z.object({
  postId: z.uuid(),
  key: z.string().min(8).max(100),
});

export type PostImageRatio = "1:1" | "4:5" | "9:16" | "16:9";

/** Format de l'image selon le réseau et le format : vertical pour la vidéo, portrait pour Instagram. */
export function postImageRatio(platform: string, format: string | null): PostImageRatio {
  if (format === "reel" || format === "story" || format === "video_short" || platform === "tiktok") return "9:16";
  if (platform === "linkedin") return "1:1";
  return "4:5";
}

/** Description envoyée au modèle d'image : celle de l'IA, sinon le titre et l'accroche. */
export function postImageDescription(p: { image_prompt: string | null; title: string; hook: string | null }): string {
  const own = p.image_prompt?.trim();
  if (own) return own.slice(0, 600);
  return `Illustration d'ambiance pour une publication intitulée « ${p.title} »${p.hook ? ` : ${p.hook}` : ""}`.slice(0, 600);
}

const hashtag = z
  .string()
  .trim()
  .transform((s) => s.replace(/^#+/, ""))
  .pipe(z.string().regex(/^[\p{L}\p{N}_]{2,60}$/u, "Hashtag invalide."));

export const postEditSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1, "Le titre est obligatoire.").max(200, "200 caractères maximum."),
  hook: z.string().trim().max(500, "500 caractères maximum."),
  body: z.string().trim().max(5000, "5 000 caractères maximum."),
  cta: z.string().trim().max(300, "300 caractères maximum."),
  hashtags: z
    .string()
    .transform((s) => s.split(/[\s,]+/).filter(Boolean))
    .pipe(z.array(hashtag).max(30, "30 hashtags maximum."))
    .transform((list) => [...new Set(list)]),
  status: z.enum(["draft", "final"]),
});

/** Limites de caractères des textes, par réseau (affichées sous l'éditeur). */
export const platformCharLimits = { instagram: 2200, tiktok: 4000, linkedin: 3000 } as const;

/** Texte complet tel qu'il sera publié : accroche, corps, appel à l'action, hashtags. */
export function composePostText(p: { hook?: string | null; body?: string | null; cta?: string | null; hashtags?: string[] }) {
  const tags = (p.hashtags ?? []).map((h) => `#${h}`).join(" ");
  return [p.hook, p.body, p.cta, tags]
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .join("\n\n");
}
