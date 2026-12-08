import { z } from "zod";
import { MAX_OUTPUT_BYTES, MAX_TOTAL_SECONDS, videoStateSchema } from "./edit-state";

export const MAX_TRANSCRIPTION_AUDIO_BYTES = 2.5 * 1024 * 1024;

export const saveProjectSchema = z.object({
  projectId: z.uuid(),
  title: z.string().trim().min(1, "Donnez un nom à votre vidéo.").max(120),
  state: videoStateSchema,
});

export const registerExportSchema = saveProjectSchema.extend({
  path: z.string().min(10).max(300),
  thumbPath: z.string().min(10).max(300),
  size: z.number().int().positive().max(MAX_OUTPUT_BYTES),
  duration: z.number().positive().max(MAX_TOTAL_SECONDS + 1),
  width: z.number().int().min(16).max(4096),
  height: z.number().int().min(16).max(4096),
});

export const transcribeSchema = z.object({
  projectId: z.uuid(),
  key: z.string().min(8).max(100),
  duration: z.coerce.number().positive().max(MAX_TOTAL_SECONDS + 1),
});

/** Chemins de stockage valides : dossier de l'entreprise, nom aléatoire. */
export function isValidVideoPath(path: string, organizationId: string, kind: "video" | "thumb"): boolean {
  return kind === "video"
    ? new RegExp(`^${organizationId}/[0-9a-f-]{36}\\.mp4$`).test(path)
    : new RegExp(`^${organizationId}/thumbs/[0-9a-f-]{36}\\.jpg$`).test(path);
}
