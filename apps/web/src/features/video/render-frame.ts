import { computeCrop } from "@/features/studio/image-ops";
import { fontFamily, roundRect, withAlpha, wrap } from "@/features/studio/render";
import { cueAt, fadeAmount, videoFormats, type VideoState } from "./edit-state";

export type FrameSource = CanvasImageSource & { width?: number; height?: number };
type Ctx = CanvasRenderingContext2D;

const sizeOf = (src: FrameSource): { w: number; h: number } => {
  if (typeof HTMLVideoElement !== "undefined" && src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight };
  if (typeof VideoFrame !== "undefined" && src instanceof VideoFrame) return { w: src.displayWidth, h: src.displayHeight };
  return { w: Number(src.width) || 1, h: Number(src.height) || 1 };
};

/**
 * Dessine une image de la vidéo finale à l'instant t : image du clip (recadrée ou sur fond flou),
 * titre d'ouverture, logo, sous-titre, fondu. Même fonction pour l'aperçu et pour l'export.
 */
export function drawFrame(
  ctx: Ctx,
  state: VideoState,
  t: number,
  source: FrameSource | null,
  logo: CanvasImageSource & { width: number; height: number } | null,
  scale = 1,
): void {
  const out = videoFormats[state.format];
  const W = Math.round(out.w * scale);
  const H = Math.round(out.h * scale);
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = "high";

  if (source) {
    const { w: sw, h: sh } = sizeOf(source);
    if (state.fit === "cover" || Math.abs(sw / sh - W / H) < 0.02) {
      const c = computeCrop(sw, sh, W, H, 1, 0.5, 0.5);
      ctx.drawImage(source, c.sx, c.sy, c.sw, c.sh, 0, 0, W, H);
    } else {
      // Fond : la même image agrandie et floutée ; devant : l'image entière.
      const c = computeCrop(sw, sh, W, H, 1, 0.5, 0.5);
      drawBlurred(ctx, source, c, W, H);
      const k = Math.min(W / sw, H / sh);
      const dw = sw * k;
      const dh = sh * k;
      ctx.drawImage(source, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }
  }

  const fade = fadeAmount(state, t);
  if (fade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${fade})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (logo && state.logo.enabled) drawLogo(ctx, logo, state.logo, W, H);
  if (state.title.text.trim() && t < state.title.duration) drawTitle(ctx, state.title, W, H, t);
  if (state.subtitles.enabled) {
    const cue = cueAt(state.subtitles.cues, t);
    if (cue?.text.trim()) drawSubtitle(ctx, state.subtitles, cue.text, W, H);
  }
  ctx.restore();
}

/**
 * Fond flou sans `ctx.filter` (ignoré par Safari, donc sur iPhone) : l'image est réduite
 * dans une toute petite toile puis réagrandie avec lissage, ce qui la floute partout.
 */
let blurCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;
function drawBlurred(ctx: Ctx, source: FrameSource, c: { sx: number; sy: number; sw: number; sh: number }, W: number, H: number) {
  const bw = Math.max(4, Math.round(W / 28));
  const bh = Math.max(4, Math.round(H / 28));
  if (!blurCanvas) {
    blurCanvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(bw, bh) : document.createElement("canvas");
  }
  if (blurCanvas.width !== bw || blurCanvas.height !== bh) {
    blurCanvas.width = bw;
    blurCanvas.height = bh;
  }
  const small = blurCanvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (small) {
    small.imageSmoothingEnabled = true;
    small.imageSmoothingQuality = "high";
    small.drawImage(source, c.sx, c.sy, c.sw, c.sh, 0, 0, bw, bh);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(blurCanvas, 0, 0, bw, bh, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
  }
  // Assombrit le fond pour détacher l'image entière posée devant.
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fillRect(0, 0, W, H);
}

function drawLogo(ctx: Ctx, logo: CanvasImageSource & { width: number; height: number }, l: VideoState["logo"], W: number, H: number) {
  const width = (Math.min(W, H) * l.size) / 100;
  const height = (width * logo.height) / logo.width;
  const m = Math.round(Math.min(W, H) * 0.045);
  const x = l.position.endsWith("left") ? m : W - width - m;
  const y = l.position.startsWith("top") ? m : H - height - m;
  ctx.drawImage(logo, x, y, width, height);
}

function drawTitle(ctx: Ctx, title: VideoState["title"], W: number, H: number, t: number) {
  // Apparition et disparition en douceur (0,3 s).
  const alpha = Math.min(1, t / 0.3, (title.duration - t) / 0.3);
  ctx.globalAlpha = Math.max(0, alpha);
  const base = Math.min(W, H);
  const size = Math.round(base * 0.08);
  ctx.font = `800 ${size}px ${fontFamily("sans")}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const pad = Math.round(base * 0.06);
  const lines = wrap(ctx, title.text.trim(), W - pad * 2).slice(0, 4);
  const lineH = size * 1.18;
  const blockH = lines.length * lineH;
  const centerY = title.position === "top" ? H * 0.16 : title.position === "center" ? H / 2 : H * 0.8;
  if (title.background === "band") {
    ctx.fillStyle = withAlpha(title.backgroundColor, 0.9);
    ctx.fillRect(0, centerY - blockH / 2 - pad * 0.6, W, blockH + pad * 1.2);
  } else {
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = size * 0.3;
  }
  ctx.fillStyle = title.color;
  lines.forEach((line, i) => ctx.fillText(line, W / 2, centerY - blockH / 2 + lineH * (i + 0.5)));
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawSubtitle(ctx: Ctx, s: VideoState["subtitles"], text: string, W: number, H: number) {
  const base = Math.min(W, H);
  const size = Math.round(base * 0.058);
  ctx.font = `800 ${size}px ${fontFamily("sans")}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const pad = Math.round(base * 0.05);
  const lines = wrap(ctx, text.trim(), W * 0.84).slice(0, 3);
  const lineH = size * 1.22;
  const blockH = lines.length * lineH;
  // En bas, au-dessus de la zone des boutons des réseaux (≈ 20 % de la hauteur en 9:16).
  const centerY = s.position === "center" ? H / 2 : H - H * (H > W ? 0.22 : 0.12) - blockH / 2;

  if (s.style === "bandeau") {
    ctx.fillStyle = withAlpha(s.backgroundColor, 0.88);
    ctx.fillRect(0, centerY - blockH / 2 - pad * 0.5, W, blockH + pad);
  } else if (s.style === "encadre") {
    ctx.fillStyle = withAlpha(s.backgroundColor, 0.9);
    lines.forEach((line, i) => {
      const w = ctx.measureText(line).width + pad;
      roundRect(ctx, (W - w) / 2, centerY - blockH / 2 + lineH * i, w, lineH, size * 0.25);
    });
  }
  lines.forEach((line, i) => {
    const y = centerY - blockH / 2 + lineH * (i + 0.5);
    if (s.style === "classique") {
      ctx.lineJoin = "round";
      ctx.lineWidth = size * 0.16;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.strokeText(line, W / 2, y);
    }
    ctx.fillStyle = s.color;
    ctx.fillText(line, W / 2, y);
  });
}
