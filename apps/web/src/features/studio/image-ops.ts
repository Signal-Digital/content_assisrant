/**
 * Opérations sur les pixels, sans dépendance au navigateur (testables).
 * Les données sont au format RGBA (Uint8ClampedArray, 4 octets par pixel).
 */

export type CropRect = { sx: number; sy: number; sw: number; sh: number; cx: number; cy: number };

/**
 * Zone de la photo à afficher pour remplir un cadre outW × outH.
 * zoom = 1 : la plus grande zone possible ; le centre (cx, cy) est ramené dans les limites.
 */
export function computeCrop(imgW: number, imgH: number, outW: number, outH: number, zoom: number, cx: number, cy: number): CropRect {
  const target = outW / outH;
  let sw = imgW;
  let sh = imgW / target;
  if (sh > imgH) {
    sh = imgH;
    sw = imgH * target;
  }
  sw /= zoom;
  sh /= zoom;
  const halfW = sw / 2 / imgW;
  const halfH = sh / 2 / imgH;
  const ccx = Math.min(Math.max(cx, halfW), 1 - halfW);
  const ccy = Math.min(Math.max(cy, halfH), 1 - halfH);
  return { sx: ccx * imgW - sw / 2, sy: ccy * imgH - sh / 2, sw, sh, cx: ccx, cy: ccy };
}

export type Adjust = { brightness: number; contrast: number; saturation: number };

/** Luminosité, contraste et saturation (100 = inchangé), appliqués sur place. */
export function applyAdjustments(data: Uint8ClampedArray, adj: Adjust): void {
  const b = adj.brightness / 100;
  const c = adj.contrast / 100;
  const s = adj.saturation / 100;
  if (b === 1 && c === 1 && s === 1) return;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i]! * b;
    let g = data[i + 1]! * b;
    let bl = data[i + 2]! * b;
    r = (r - 128) * c + 128;
    g = (g - 128) * c + 128;
    bl = (bl - 128) * c + 128;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    data[i] = l + (r - l) * s;
    data[i + 1] = l + (g - l) * s;
    data[i + 2] = l + (bl - l) * s;
  }
}

/** Netteté (masque flou 3×3). amount de 0 à 100. */
export function sharpen(data: Uint8ClampedArray, w: number, h: number, amount: number): Uint8ClampedArray {
  if (amount <= 0) return data;
  const k = (amount / 100) * 1.5;
  const out = new Uint8ClampedArray(data);
  const row = w * 4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * row + x * 4;
      for (let ch = 0; ch < 3; ch++) {
        const p = i + ch;
        const blur = (data[p - 4]! + data[p + 4]! + data[p - row]! + data[p + row]!) / 4;
        out[p] = data[p]! + k * (data[p]! - blur);
      }
    }
  }
  return out;
}

/** Histogramme de luminance (256 cases). step : échantillonnage d'un pixel sur N. */
export function luminanceHistogram(data: Uint8ClampedArray, step = 4): number[] {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < data.length; i += 4 * step) {
    const l = Math.round(0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!);
    hist[l]!++;
  }
  return hist;
}

/**
 * Amélioration automatique : étire l'histogramme (1 % de pixels coupés de chaque côté),
 * corrige l'exposition moyenne et ravive légèrement les couleurs. Réglages modérés.
 */
export function autoEnhance(hist: number[]): { brightness: number; contrast: number; saturation: number; sharpness: number } {
  const total = hist.reduce((a, b) => a + b, 0) || 1;
  const percentile = (p: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v]!;
      if (acc / total >= p) return v;
    }
    return 255;
  };
  const lo = percentile(0.01);
  const hi = percentile(0.99);
  const mean = hist.reduce((a, n, v) => a + n * v, 0) / total;
  const range = Math.max(hi - lo, 1);
  const contrast = clamp(Math.round((255 / range) * 100), 100, 130);
  const brightness = clamp(Math.round((128 / Math.max(mean, 1)) * 100), 90, 125);
  return { brightness, contrast, saturation: 110, sharpness: 20 };
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Dimensions réduites pour qu'aucun côté ne dépasse max (proportions conservées). */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const r = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * r), h: Math.round(h * r) };
}
