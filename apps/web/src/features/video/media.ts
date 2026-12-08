"use client";

import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  canEncodeAudio,
  canEncodeVideo,
  type InputAudioTrack,
  type InputVideoTrack,
} from "mediabunny";
import {
  FADE_SECONDS,
  FRAME_RATE,
  clipLength,
  totalDuration,
  videoBitrateFor,
  videoFormats,
  type Clip,
  type VideoState,
} from "./edit-state";
import { drawFrame, type FrameSource } from "./render-frame";

/** Erreur affichable telle quelle à l'utilisateur. */
export class VideoError extends Error {}

export const MAX_IMPORT_BYTES = 4 * 1024 * 1024 * 1024;

/** Le navigateur sait-il monter une vidéo (décodage + encodage H.264) ? */
export async function browserSupport(): Promise<{ ok: boolean; reason?: string }> {
  if (typeof window === "undefined" || typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined")
    return {
      ok: false,
      reason:
        "Votre navigateur ne permet pas le montage vidéo. Utilisez une version récente de Chrome, Edge ou Safari (iPhone : iOS 26 ou plus récent).",
    };
  if (!(await canEncodeVideo("avc", { width: 1080, height: 1920, bitrate: 4_000_000 })))
    return { ok: false, reason: "Votre navigateur ne sait pas créer de vidéo MP4. Mettez-le à jour ou essayez Chrome." };
  return { ok: true };
}

let aacReady: Promise<void> | null = null;
/** Encodeur AAC de secours (Firefox, Linux, anciens Safari) chargé seulement si nécessaire. */
function ensureAac(): Promise<void> {
  aacReady ??= (async () => {
    if (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: 128_000 })) return;
    const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
    registerAacEncoder();
  })();
  return aacReady;
}

const openInput = (file: Blob) => new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });

/** Analyse un fichier choisi : durée, dimensions, son, et capacité du navigateur à le lire. */
export async function probeClip(file: File): Promise<Omit<Clip, "id" | "trimStart" | "trimEnd" | "muted">> {
  if (file.size > MAX_IMPORT_BYTES) throw new VideoError(`« ${file.name} » dépasse 4 Go.`);
  const input = openInput(file);
  try {
    let video: InputVideoTrack | null = null;
    try {
      video = await input.getPrimaryVideoTrack();
    } catch {
      throw new VideoError(`« ${file.name} » n'est pas une vidéo prise en charge (MP4, MOV ou WEBM).`);
    }
    if (!video) throw new VideoError(`« ${file.name} » ne contient pas d'image vidéo.`);
    if (!(await video.canDecode()))
      throw new VideoError(
        `Votre navigateur ne sait pas lire le format de « ${file.name} » (souvent le HEVC des iPhone). ` +
          "Faites le montage depuis l'iPhone lui-même (Safari), ou réglez Appareil photo → Formats → « Le plus compatible ».",
      );
    const audio = await input.getPrimaryAudioTrack().catch(() => null);
    const hasAudio = !!audio && (await audio.canDecode().catch(() => false));
    const duration = await input.computeDuration();
    if (!(duration > 0)) throw new VideoError(`La durée de « ${file.name} » est illisible.`);
    return {
      name: file.name.slice(0, 255),
      size: file.size,
      lastModified: Math.max(0, Math.round(file.lastModified)),
      duration: Math.round(duration * 1000) / 1000,
      width: video.displayWidth,
      height: video.displayHeight,
      hasAudio,
    };
  } finally {
    input.dispose();
  }
}

// ---------------------------------------------------------------------------
// Son : mixage de la bande-son finale (découpes, sourdine, fondus)
// ---------------------------------------------------------------------------

/** Assemble la bande-son finale à la fréquence voulue (stéréo pour l'export, mono pour la transcription). */
export async function mixAudio(
  state: VideoState,
  files: Map<string, File>,
  sampleRate: number,
  channels: 1 | 2,
  onProgress?: (p: number) => void,
): Promise<AudioBuffer> {
  const total = totalDuration(state);
  const length = Math.max(1, Math.ceil(total * sampleRate));
  const out = Array.from({ length: channels }, () => new Float32Array(length));
  let offset = 0;
  for (let i = 0; i < state.clips.length; i++) {
    const clip = state.clips[i]!;
    const len = clipLength(clip);
    const file = files.get(clip.id);
    if (file && clip.hasAudio && !clip.muted) {
      const input = openInput(file);
      try {
        const track = (await input.getPrimaryAudioTrack()) as InputAudioTrack | null;
        if (track) {
          const first = await track.getFirstTimestamp();
          const from = first + clip.trimStart;
          const to = first + clip.trimEnd;
          const sink = new AudioBufferSink(track);
          for await (const { buffer, timestamp } of sink.buffers(from, to)) {
            copyInto(out, buffer, timestamp - from + offset, offset, offset + len, sampleRate);
          }
        }
      } finally {
        input.dispose();
      }
      if (state.transition === "fade") applyFades(out, sampleRate, offset, len, i > 0, i < state.clips.length - 1);
    }
    offset += len;
    onProgress?.(Math.min(1, offset / Math.max(total, 0.001)));
  }
  const result = new AudioBuffer({ length, numberOfChannels: channels, sampleRate });
  out.forEach((data, ch) => result.copyToChannel(data, ch));
  return result;
}

/** Copie (et rééchantillonne) un bloc décodé à sa place, sans déborder du clip. */
function copyInto(out: Float32Array[], buf: AudioBuffer, at: number, clipFrom: number, clipTo: number, rate: number) {
  const srcRate = buf.sampleRate;
  const startIdx = Math.max(Math.ceil(at * rate), Math.ceil(clipFrom * rate));
  const endIdx = Math.min(Math.floor((at + buf.duration) * rate), Math.floor(clipTo * rate), out[0]!.length);
  const src = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
  for (let ch = 0; ch < out.length; ch++) {
    const dest = out[ch]!;
    // Mono demandé : moyenne des canaux ; stéréo depuis mono : même canal des deux côtés.
    for (let j = startIdx; j < endIdx; j++) {
      const pos = (j / rate - at) * srcRate;
      const k = Math.floor(pos);
      const f = pos - k;
      let v = 0;
      if (out.length === 1) {
        for (const s of src) v += (s[k] ?? 0) * (1 - f) + (s[k + 1] ?? s[k] ?? 0) * f;
        v /= src.length;
      } else {
        const s = src[Math.min(ch, src.length - 1)]!;
        v = (s[k] ?? 0) * (1 - f) + (s[k + 1] ?? s[k] ?? 0) * f;
      }
      dest[j] = v;
    }
  }
}

function applyFades(out: Float32Array[], rate: number, start: number, len: number, fadeIn: boolean, fadeOut: boolean) {
  const d = Math.min(FADE_SECONDS, len / 3);
  const n = Math.floor(d * rate);
  const s0 = Math.floor(start * rate);
  const e0 = Math.floor((start + len) * rate);
  for (const data of out) {
    for (let k = 0; k < n; k++) {
      const g = k / n;
      if (fadeIn && s0 + k < data.length) data[s0 + k]! *= g;
      if (fadeOut && e0 - 1 - k >= 0 && e0 - 1 - k < data.length) data[e0 - 1 - k]! *= g;
    }
  }
}

/**
 * Bande-son compressée (AAC 64 kb/s) envoyée pour la transcription : ≈ 0,5 Mo par minute.
 * En stéréo : l'encodeur AAC de secours (WebAssembly) se bloque en fin de fichier mono.
 */
export async function audioForTranscription(state: VideoState, files: Map<string, File>): Promise<Blob> {
  await ensureAac();
  const mixed = await mixAudio(state, files, 48000, 2);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const source = new AudioBufferSource({ codec: "aac", bitrate: 64_000 });
  output.addAudioTrack(source);
  await output.start();
  await source.add(mixed);
  await output.finalize();
  return new Blob([output.target.buffer!], { type: "audio/mp4" });
}

// ---------------------------------------------------------------------------
// Export MP4 (H.264 + AAC), entièrement dans le navigateur
// ---------------------------------------------------------------------------

export type ExportResult = { video: Blob; thumb: Blob; duration: number; width: number; height: number };

export async function exportVideo(opts: {
  state: VideoState;
  files: Map<string, File>;
  logo: (CanvasImageSource & { width: number; height: number }) | null;
  onProgress: (p: number, label: string) => void;
  signal?: AbortSignal;
}): Promise<ExportResult> {
  const { state, files, logo, onProgress, signal } = opts;
  const { w: W, h: H } = videoFormats[state.format];
  const total = totalDuration(state);
  await ensureAac();

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false })!;

  onProgress(0, "Préparation du son…");
  const audio = await mixAudio(state, files, 48000, 2, (p) => onProgress(p * 0.1, "Préparation du son…"));

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const videoSource = new CanvasSource(canvas, {
    codec: "avc",
    bitrate: videoBitrateFor(total),
    keyFrameInterval: 2,
  });
  const audioSource = new AudioBufferSource({ codec: "aac", bitrate: 128_000 });
  output.addVideoTrack(videoSource, { frameRate: FRAME_RATE });
  output.addAudioTrack(audioSource);

  const abort = async () => {
    await output.cancel().catch(() => {});
    throw new VideoError("Export annulé.");
  };

  await output.start();
  await audioSource.add(audio);

  const thumbAt = Math.min(1, total / 2);
  let thumb: Blob | null = null;
  const frameDur = 1 / FRAME_RATE;
  let t0 = 0;

  for (const clip of state.clips) {
    const file = files.get(clip.id);
    if (!file) throw new VideoError(`Le fichier « ${clip.name} » n'est plus disponible : sélectionnez-le à nouveau.`);
    const len = clipLength(clip);
    const frames = Math.max(1, Math.round(len * FRAME_RATE));
    const input = openInput(file);
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new VideoError(`« ${clip.name} » ne contient pas d'image vidéo.`);
      const first = await track.getFirstTimestamp();
      // Décodage directement à la taille utile (une vidéo 4K est réduite dès la lecture).
      const k = Math.min(1, Math.max(W / track.displayWidth, H / track.displayHeight) * 1.05);
      const sink = new CanvasSink(track, {
        width: Math.max(2, Math.round(track.displayWidth * k)),
        height: Math.max(2, Math.round(track.displayHeight * k)),
        fit: "fill",
        poolSize: 2,
      });
      const times = Array.from({ length: frames }, (_, n) => first + clip.trimStart + n * frameDur);
      let n = 0;
      let last: HTMLCanvasElement | OffscreenCanvas | null = null;
      for await (const wrapped of sink.canvasesAtTimestamps(times)) {
        if (signal?.aborted) await abort();
        if (wrapped) last = wrapped.canvas;
        const t = Math.min(t0 + n * frameDur, total);
        drawFrame(ctx, state, t, last as FrameSource | null, logo);
        await videoSource.add(t, frameDur);
        if (!thumb && t >= thumbAt) thumb = await thumbnailOf(canvas);
        n++;
        if (n % 10 === 0) onProgress(0.1 + 0.88 * Math.min(1, t / total), "Création de la vidéo…");
      }
    } finally {
      input.dispose();
    }
    t0 += len;
  }

  onProgress(0.99, "Finalisation…");
  await output.finalize();
  const video = new Blob([output.target.buffer!], { type: "video/mp4" });
  thumb ??= await thumbnailOf(canvas);
  onProgress(1, "Terminé");
  return { video, thumb, duration: total, width: W, height: H };
}

async function thumbnailOf(canvas: HTMLCanvasElement): Promise<Blob> {
  const k = 480 / Math.max(canvas.width, canvas.height);
  const small = document.createElement("canvas");
  small.width = Math.round(canvas.width * k);
  small.height = Math.round(canvas.height * k);
  small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
  return new Promise((resolve, reject) =>
    small.toBlob((b) => (b ? resolve(b) : reject(new Error("miniature"))), "image/jpeg", 0.85),
  );
}
