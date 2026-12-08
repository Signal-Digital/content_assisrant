import { aspectRatios, type EditState } from "./edit-state";
import { applyAdjustments, computeCrop, sharpen } from "./image-ops";

type Drawable = HTMLImageElement | ImageBitmap | HTMLCanvasElement;

const dims = (img: Drawable) =>
  "naturalWidth" in img ? { w: img.naturalWidth, h: img.naturalHeight } : { w: img.width, h: img.height };

/** Police du site (Geist, nom interne généré par Next) ou police élégante. */
export function fontFamily(kind: "sans" | "serif") {
  if (kind === "serif") return 'Georgia, "Times New Roman", serif';
  const site = typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "";
  return site || '"Helvetica Neue", Arial, sans-serif';
}

/**
 * Dessine le visuel complet (recadrage, réglages, texte, logo) dans le canvas.
 * scale < 1 pour l'aperçu en direct ; 1 pour l'export en pleine résolution.
 */
export function renderVisual(
  canvas: HTMLCanvasElement,
  photo: Drawable,
  logo: Drawable | null,
  state: EditState,
  scale = 1,
): void {
  const out = aspectRatios[state.ratio];
  const W = Math.round(out.w * scale);
  const H = Math.round(out.h * scale);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";

  const { w: iw, h: ih } = dims(photo);
  const c = computeCrop(iw, ih, W, H, state.crop.zoom, state.crop.cx, state.crop.cy);
  // Fond blanc sous les photos détourées (transparentes) : le visuel est exporté en JPEG.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(photo, c.sx, c.sy, c.sw, c.sh, 0, 0, W, H);

  const a = state.adjust;
  if (a.brightness !== 100 || a.contrast !== 100 || a.saturation !== 100 || a.sharpness > 0) {
    const img = ctx.getImageData(0, 0, W, H);
    applyAdjustments(img.data, a);
    const data = sharpen(img.data, W, H, a.sharpness);
    if (data !== img.data) img.data.set(data);
    ctx.putImageData(img, 0, 0);
  }

  drawText(ctx, state.text, W, H);
  if (logo && state.logo.enabled) drawLogo(ctx, logo, state.logo, W, H);
}

function drawText(ctx: CanvasRenderingContext2D, t: EditState["text"], W: number, H: number) {
  const content = t.content.trim();
  if (!content) return;
  const base = Math.min(W, H);
  const size = Math.round(base * { s: 0.05, m: 0.07, l: 0.095 }[t.size]);
  ctx.font = `700 ${size}px ${fontFamily(t.font)}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const pad = Math.round(base * 0.06);
  const lines = wrap(ctx, content, W - pad * 2 - (t.background === "box" ? pad : 0)).slice(0, 5);
  const lineH = size * 1.2;
  const blockH = lines.length * lineH;
  const centerY = t.position === "top" ? pad + blockH / 2 + pad / 2 : t.position === "center" ? H / 2 : H - pad - blockH / 2 - pad / 2;

  if (t.background === "band") {
    ctx.fillStyle = withAlpha(t.backgroundColor, 0.88);
    const bandH = blockH + pad * 1.2;
    const y = t.position === "top" ? 0 : t.position === "bottom" ? H - bandH : centerY - bandH / 2;
    ctx.fillRect(0, y, W, bandH);
  } else if (t.background === "box") {
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const bw = maxW + pad * 1.4;
    const bh = blockH + pad;
    ctx.fillStyle = withAlpha(t.backgroundColor, 0.9);
    roundRect(ctx, (W - bw) / 2, centerY - bh / 2, bw, bh, size * 0.35);
  } else {
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = size * 0.25;
  }

  ctx.fillStyle = t.color;
  lines.forEach((line, i) => ctx.fillText(line, W / 2, centerY - blockH / 2 + lineH * (i + 0.5)));
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: Drawable, l: EditState["logo"], W: number, H: number) {
  const { w: lw, h: lh } = dims(logo);
  const width = (W * l.size) / 100;
  const height = (width * lh) / lw;
  const m = Math.round(Math.min(W, H) * 0.04);
  const x = l.position.endsWith("left") ? m : W - width - m;
  const y = l.position.startsWith("top") ? m : H - height - m;
  ctx.drawImage(logo, x, y, width, height);
}

export function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function withAlpha(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Charge une image distante (URL signée) utilisable dans un canvas.
 * Téléchargée en mode CORS puis lue localement : évite qu'une copie en cache sans
 * en-têtes CORS (image déjà affichée ailleurs sur le site) ne bloque le dessin.
 */
export async function loadImage(url: string): Promise<HTMLImageElement> {
  const res = await fetch(url, { mode: "cors", cache: "no-store" });
  if (!res.ok) throw new Error("Image illisible");
  const objectUrl = URL.createObjectURL(await res.blob());
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Image illisible"));
    };
    img.src = objectUrl;
  });
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/jpeg", quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export impossible"))), type, quality),
  );
}
