import { z } from "zod";

/** Formats proposés pour les images créées ou retouchées par l'IA. */
export const aiAspectRatios = [
  { value: "1:1", label: "Carré (1:1)" },
  { value: "4:5", label: "Portrait (4:5)" },
  { value: "9:16", label: "Story (9:16)" },
  { value: "16:9", label: "Paysage (16:9)" },
] as const;
const ratio = z.enum(["1:1", "4:5", "9:16", "16:9"]);

/** Au-delà de ce côté, « Améliorer la résolution » n'apporte rien : l'opération est refusée sans débit. */
export const UPSCALE_MAX_SOURCE_SIDE = 2048;
/** Côté maximal de l'image envoyée au fournisseur (au-delà, plus lent sans gain visible). */
export const AI_INPUT_MAX_SIDE = 2048;

const key = z.string().min(8).max(100);
const text = z.string().trim().min(3, "Décrivez votre demande en quelques mots.").max(500, "500 caractères maximum.");

export const aiPhotoSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("image.remove_background"), sourceId: z.uuid(), key }),
  z.object({ operation: z.literal("image.upscale"), sourceId: z.uuid(), key }),
  z.object({
    operation: z.literal("image.edit"),
    sourceId: z.uuid(),
    instruction: text,
    aspectRatio: z.union([z.literal("auto"), ratio]).default("auto"),
    key,
  }),
  z.object({ operation: z.literal("image.generate"), description: text, aspectRatio: ratio.default("1:1"), key }),
]);
export type AiPhotoInput = z.input<typeof aiPhotoSchema>;
