import { z } from "zod";
import { readableOn, type BrandColors } from "@/features/studio/edit-state";

/** Formats de sortie (pixels) : 9:16 pour Reels / TikTok / Stories. */
export const videoFormats = {
  "9:16": { w: 1080, h: 1920, label: "Vertical 9:16" },
  "1:1": { w: 1080, h: 1080, label: "Carré 1:1" },
  "4:5": { w: 1080, h: 1350, label: "Portrait 4:5" },
  "16:9": { w: 1920, h: 1080, label: "Paysage 16:9" },
} as const;
export type VideoFormat = keyof typeof videoFormats;
export const videoFormatKeys = Object.keys(videoFormats) as VideoFormat[];

/** Limites : la vidéo finale doit tenir dans 50 Mo (formule gratuite du stockage). */
export const MAX_CLIPS = 10;
export const MAX_TOTAL_SECONDS = 180;
export const MIN_CLIP_SECONDS = 0.5;
export const FRAME_RATE = 30;
export const MAX_OUTPUT_BYTES = 50 * 1024 * 1024;
export const FADE_SECONDS = 0.4;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const seconds = z.number().min(0).max(36000);

export const clipSchema = z.object({
  id: z.uuid(),
  /** Le fichier reste sur l'appareil : on garde de quoi le reconnaître. */
  name: z.string().min(1).max(255),
  size: z.number().int().positive(),
  lastModified: z.number().int().nonnegative(),
  duration: z.number().positive().max(36000),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  hasAudio: z.boolean(),
  trimStart: seconds,
  trimEnd: seconds,
  muted: z.boolean(),
});
export type Clip = z.infer<typeof clipSchema>;

export const cueSchema = z.object({
  start: seconds,
  end: seconds,
  text: z.string().max(200),
});
export type Cue = z.infer<typeof cueSchema>;

export const videoStateSchema = z.object({
  version: z.literal(1),
  format: z.enum(["9:16", "1:1", "4:5", "16:9"]),
  fit: z.enum(["cover", "blur"]),
  transition: z.enum(["none", "fade"]),
  clips: z.array(clipSchema).max(MAX_CLIPS),
  title: z.object({
    text: z.string().max(120),
    duration: z.number().min(1).max(10),
    position: z.enum(["top", "center", "bottom"]),
    background: z.enum(["none", "band"]),
    color: hex,
    backgroundColor: hex,
  }),
  logo: z.object({
    enabled: z.boolean(),
    position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]),
    size: z.number().min(8).max(35),
  }),
  subtitles: z.object({
    enabled: z.boolean(),
    style: z.enum(["classique", "bandeau", "encadre"]),
    position: z.enum(["bottom", "center"]),
    color: hex,
    backgroundColor: hex,
    cues: z.array(cueSchema).max(1000),
    /** Empreinte du montage au moment de la transcription (pour signaler un décalage). */
    basedOn: z.string().max(2000).nullable(),
  }),
});
export type VideoState = z.infer<typeof videoStateSchema>;

export function defaultVideoState(colors: BrandColors): VideoState {
  return {
    version: 1,
    format: "9:16",
    fit: "blur",
    transition: "fade",
    clips: [],
    title: {
      text: "",
      duration: 3,
      position: "center",
      background: "band",
      color: readableOn(colors.primary),
      backgroundColor: colors.primary,
    },
    logo: { enabled: true, position: "top-right", size: 16 },
    subtitles: {
      enabled: false,
      style: "classique",
      position: "bottom",
      color: "#ffffff",
      backgroundColor: colors.primary,
      cues: [],
      basedOn: null,
    },
  };
}

// ---------------------------------------------------------------------------
// Ligne de temps (fonctions pures, testées)
// ---------------------------------------------------------------------------

export const clipLength = (c: Clip) => Math.max(0, c.trimEnd - c.trimStart);

export const totalDuration = (s: Pick<VideoState, "clips">) =>
  Math.round(s.clips.reduce((sum, c) => sum + clipLength(c), 0) * 1000) / 1000;

/** Début de chaque clip sur la ligne de temps finale. */
export function clipOffsets(clips: Clip[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const c of clips) {
    out.push(t);
    t += clipLength(c);
  }
  return out;
}

/** Quel clip, et quel instant du fichier d'origine, pour un instant t de la vidéo finale. */
export function locate(s: Pick<VideoState, "clips">, t: number): { index: number; sourceTime: number; local: number } | null {
  let start = 0;
  for (let i = 0; i < s.clips.length; i++) {
    const c = s.clips[i]!;
    const len = clipLength(c);
    if (t < start + len || i === s.clips.length - 1) {
      const local = Math.min(Math.max(0, t - start), len);
      return { index: i, sourceTime: c.trimStart + local, local };
    }
    start += len;
  }
  return null;
}

/** Opacité du voile noir des fondus (0 = image visible) au début et à la fin de chaque clip. */
export function fadeAmount(s: Pick<VideoState, "clips" | "transition">, t: number): number {
  if (s.transition !== "fade") return 0;
  const at = locate(s, t);
  if (!at) return 0;
  const len = clipLength(s.clips[at.index]!);
  const d = Math.min(FADE_SECONDS, len / 3);
  if (d <= 0) return 0;
  const fromStart = at.local;
  const toEnd = len - at.local;
  // Pas de fondu à l'ouverture de la vidéo ni à sa toute fin si un seul clip.
  const fadeIn = at.index > 0 && fromStart < d ? 1 - fromStart / d : 0;
  const fadeOut = at.index < s.clips.length - 1 && toEnd < d ? 1 - toEnd / d : 0;
  return Math.max(0, Math.min(1, Math.max(fadeIn, fadeOut)));
}

export const cueAt = (cues: Cue[], t: number) => cues.find((c) => t >= c.start && t < c.end) ?? null;

/** Empreinte du montage (clips et découpes) : change si la bande-son finale change. */
export const timelineSignature = (clips: Clip[]) =>
  clips.map((c) => `${c.id}:${c.trimStart.toFixed(2)}-${c.trimEnd.toFixed(2)}:${c.muted ? 0 : 1}`).join("|");

/** Débit vidéo visé pour que le fichier final tienne sous 50 Mo (marge comprise). */
export function videoBitrateFor(durationSeconds: number): number {
  const budgetBits = 45 * 1024 * 1024 * 8;
  const audioBits = 128_000 * durationSeconds;
  const bps = (budgetBits - audioBits) / Math.max(1, durationSeconds);
  return Math.round(Math.min(8_000_000, Math.max(1_500_000, bps)));
}

/** Contrôles avant export : renvoie un message d'erreur en français, ou null. */
export function validateForExport(s: VideoState): string | null {
  if (s.clips.length === 0) return "Ajoutez au moins une vidéo.";
  for (const c of s.clips) {
    if (clipLength(c) < MIN_CLIP_SECONDS) return `Le clip « ${c.name} » est trop court (0,5 s minimum).`;
  }
  if (totalDuration(s) > MAX_TOTAL_SECONDS)
    return `La vidéo finale dépasse ${MAX_TOTAL_SECONDS / 60} minutes : raccourcissez vos clips.`;
  return null;
}

export const formatTime = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`.replace(".", ",");
};
