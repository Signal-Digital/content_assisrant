import { z } from "zod";
import { contentFormats, marketingGoals, socialPlatforms } from "@content-assistant/shared";

/** Nombre d'idées produites par une génération (le coût en crédits est défini en base). */
export const IDEAS_PER_GENERATION = 5;

export const ideaSchema = z.object({
  title: z.string().describe("Titre court et concret de l'idée, 4 à 12 mots"),
  description: z.string().describe("Ce que montre ou raconte la publication, 2 à 4 phrases"),
  platform: z.enum(socialPlatforms),
  format: z.enum(contentFormats),
  objective: z.enum(marketingGoals),
  hook: z.string().describe("Première phrase accrocheuse, telle qu'elle serait publiée"),
  creation_tip: z.string().describe("Conseil pratique de réalisation : quoi photographier ou filmer, comment"),
});

export const ideasOutputSchema = z.object({
  ideas: z.array(ideaSchema).describe(`Exactement ${IDEAS_PER_GENERATION} idées, toutes différentes`),
});

export const postOutputSchema = z.object({
  title: z.string().describe("Titre interne court pour retrouver la publication"),
  hooks: z.array(z.string()).describe("3 accroches différentes, de la plus directe à la plus originale"),
  body: z.string().describe("Texte de la publication, sans l'accroche ni les hashtags"),
  cta: z.string().describe("Appel à l'action final, une phrase"),
  hashtags: z.array(z.string()).describe("Hashtags sans le caractère #, adaptés au réseau"),
  image_description: z
    .string()
    .describe("Description en français d'une image d'illustration pour cette publication, 1 à 3 phrases"),
});

export type IdeaOutput = z.infer<typeof ideaSchema>;
export type IdeasOutput = z.infer<typeof ideasOutputSchema>;
export type PostOutput = z.infer<typeof postOutputSchema>;

/** Nettoyage et contrôle métier après la validation de forme. */
export function normalizeIdeas(out: IdeasOutput): IdeaOutput[] {
  return out.ideas
    .map((i) => ({
      ...i,
      title: i.title.trim().slice(0, 200),
      description: i.description.trim().slice(0, 3000),
      hook: i.hook.trim().slice(0, 500),
      creation_tip: i.creation_tip.trim().slice(0, 2000),
    }))
    .filter((i) => i.title.length > 0)
    .slice(0, IDEAS_PER_GENERATION);
}

export function normalizePost(out: PostOutput): PostOutput {
  const hashtags = [
    ...new Set(
      out.hashtags
        .map((h) => h.trim().replace(/^#+/, "").replace(/\s+/g, ""))
        .filter((h) => /^[\p{L}\p{N}_]{2,60}$/u.test(h)),
    ),
  ].slice(0, 30);
  return {
    title: out.title.trim().slice(0, 200) || "Publication",
    hooks: out.hooks.map((h) => h.trim().slice(0, 500)).filter(Boolean).slice(0, 5),
    body: out.body.trim().slice(0, 5000),
    cta: out.cta.trim().slice(0, 300),
    hashtags,
    image_description: (out.image_description ?? "").trim().replace(/\s+/g, " ").slice(0, 600),
  };
}

/** Une publication du plan du mois : une idée complète, datée. */
export const planItemSchema = ideaSchema.extend({
  date: z.string().describe("Jour choisi, au format AAAA-MM-JJ, uniquement parmi les jours proposés"),
  occasion: z.string().describe("Temps fort ou événement utilisé pour cette publication, ou chaîne vide"),
});

export const planOutputSchema = z.object({
  items: z.array(planItemSchema).describe("Les publications du mois, dans l'ordre chronologique"),
});

export type PlanItem = z.infer<typeof planItemSchema>;
export type PlanOutput = z.infer<typeof planOutputSchema>;

/** Contrôle métier du plan : jours autorisés uniquement, une publication par jour et par réseau, nombre plafonné. */
export function normalizePlan(out: PlanOutput, allowedDays: ReadonlySet<string>, max: number): PlanItem[] {
  const seen = new Set<string>();
  const items: PlanItem[] = [];
  for (const i of [...out.items].sort((a, b) => a.date.localeCompare(b.date))) {
    const date = i.date.trim();
    if (!allowedDays.has(date)) continue;
    const slot = `${date}|${i.platform}`;
    if (seen.has(slot)) continue;
    const title = i.title.trim().slice(0, 200);
    if (!title) continue;
    seen.add(slot);
    items.push({
      ...i,
      date,
      title,
      description: i.description.trim().slice(0, 3000),
      hook: i.hook.trim().slice(0, 500),
      creation_tip: i.creation_tip.trim().slice(0, 2000),
      occasion: i.occasion.trim().slice(0, 200),
    });
    if (items.length >= max) break;
  }
  return items;
}
