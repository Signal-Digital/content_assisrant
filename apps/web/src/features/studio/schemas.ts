import { z } from "zod";
import { editStateSchema } from "./edit-state";

/** Taille maximale d'un fichier choisi par l'utilisateur (avant compression dans le navigateur). */
export const IMPORT_MAX_BYTES = 40 * 1024 * 1024;
/** Taille maximale d'un fichier stocké (après compression). */
export const STORED_MAX_BYTES = 15 * 1024 * 1024;
/** Côté le plus long d'une photo stockée (au-delà, aucun gain visible sur les réseaux). */
export const PHOTO_MAX_SIDE = 4096;
export const THUMB_MAX_SIDE = 480;
export const STORED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const storedFile = z.object({
  path: z.string().min(10).max(300),
  thumbPath: z.string().min(10).max(300),
  mime: z.enum(STORED_TYPES),
  size: z.number().int().positive().max(STORED_MAX_BYTES),
  width: z.number().int().min(1).max(20000),
  height: z.number().int().min(1).max(20000),
});

export const registerPhotoSchema = storedFile.extend({ filename: z.string().max(255) });

export const saveVisualSchema = storedFile.extend({
  projectId: z.uuid().nullable(),
  sourceId: z.uuid(),
  title: z.string().trim().min(1).max(120),
  editState: editStateSchema,
});

/** Chemin de stockage valide : dans le dossier de l'entreprise, nom aléatoire, extension d'image. */
export function isValidPhotoPath(path: string, organizationId: string): boolean {
  return new RegExp(`^${organizationId}/(thumbs/)?[0-9a-f-]{36}\\.(jpg|png|webp)$`).test(path);
}
