import { z } from "zod";

/** Formats des réseaux sociaux, en pixels de sortie. */
export const aspectRatios = {
  "1:1": { w: 1080, h: 1080, label: "Carré 1:1", hint: "Publication Instagram, LinkedIn" },
  "4:5": { w: 1080, h: 1350, label: "Portrait 4:5", hint: "Publication Instagram (le plus visible)" },
  "9:16": { w: 1080, h: 1920, label: "Vertical 9:16", hint: "Story, Reel, TikTok" },
  "1.91:1": { w: 1200, h: 628, label: "Paysage 1,91:1", hint: "Lien LinkedIn" },
} as const;
export type AspectRatio = keyof typeof aspectRatios;
export const aspectRatioKeys = Object.keys(aspectRatios) as AspectRatio[];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const editStateSchema = z.object({
  ratio: z.enum(aspectRatioKeys as [AspectRatio, ...AspectRatio[]]),
  crop: z.object({
    zoom: z.number().min(1).max(5),
    /** Centre du cadrage dans la photo, de 0 à 1. */
    cx: z.number().min(0).max(1),
    cy: z.number().min(0).max(1),
  }),
  adjust: z.object({
    brightness: z.number().int().min(50).max(150),
    contrast: z.number().int().min(50).max(150),
    saturation: z.number().int().min(0).max(200),
    sharpness: z.number().int().min(0).max(100),
  }),
  text: z.object({
    content: z.string().max(200),
    position: z.enum(["top", "center", "bottom"]),
    size: z.enum(["s", "m", "l"]),
    color: hex,
    background: z.enum(["none", "band", "box"]),
    backgroundColor: hex,
    font: z.enum(["sans", "serif"]),
  }),
  logo: z.object({
    enabled: z.boolean(),
    position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]),
    /** Largeur du logo en % de la largeur du visuel. */
    size: z.number().int().min(5).max(40),
  }),
  template: z.string().max(40).nullable(),
});

export type EditState = z.infer<typeof editStateSchema>;
export type BrandColors = { primary: string; secondary: string; accent: string };

export const defaultAdjust: EditState["adjust"] = { brightness: 100, contrast: 100, saturation: 100, sharpness: 0 };

export function defaultEditState(colors: BrandColors): EditState {
  return {
    ratio: "4:5",
    crop: { zoom: 1, cx: 0.5, cy: 0.5 },
    adjust: { ...defaultAdjust },
    text: {
      content: "",
      position: "bottom",
      size: "m",
      color: "#ffffff",
      background: "band",
      backgroundColor: colors.primary,
      font: "sans",
    },
    logo: { enabled: false, position: "bottom-right", size: 18 },
    template: null,
  };
}

/** Gabarits aux couleurs de la marque : un point de départ, tout reste modifiable. */
export const templates = [
  { key: "annonce", label: "Annonce", description: "Bandeau en bas, couleur principale" },
  { key: "citation", label: "Citation", description: "Encadré centré, police élégante" },
  { key: "promo", label: "Promo", description: "Grand titre en haut, couleur d'accent" },
  { key: "signature", label: "Signature", description: "Photo seule et logo discret" },
] as const;
export type TemplateKey = (typeof templates)[number]["key"];

export function applyTemplate(state: EditState, key: TemplateKey, colors: BrandColors, hasLogo: boolean): EditState {
  const text = { ...state.text };
  const logo = { ...state.logo, enabled: hasLogo };
  switch (key) {
    case "annonce":
      Object.assign(text, { position: "bottom", size: "m", background: "band", backgroundColor: colors.primary, color: readableOn(colors.primary), font: "sans" });
      Object.assign(logo, { position: "top-right", size: 18 });
      break;
    case "citation":
      Object.assign(text, { position: "center", size: "m", background: "box", backgroundColor: colors.secondary, color: readableOn(colors.secondary), font: "serif" });
      Object.assign(logo, { position: "bottom-right", size: 14 });
      break;
    case "promo":
      Object.assign(text, { position: "top", size: "l", background: "band", backgroundColor: colors.accent, color: readableOn(colors.accent), font: "sans" });
      Object.assign(logo, { position: "bottom-left", size: 20 });
      break;
    case "signature":
      Object.assign(text, { content: "", background: "none" });
      Object.assign(logo, { position: "bottom-right", size: 16 });
      break;
  }
  return { ...state, text, logo, template: key };
}

/** Blanc ou bleu nuit selon la couleur de fond, pour un texte lisible. */
export function readableOn(bg: string): string {
  const n = parseInt(bg.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return lum > 0.4 ? "#0b1f3a" : "#ffffff";
}

export function brandColorsOf(raw: unknown): BrandColors {
  const c = (raw ?? {}) as Partial<BrandColors>;
  const ok = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
  return { primary: ok(c.primary, "#0b1f3a"), secondary: ok(c.secondary, "#ffffff"), accent: ok(c.accent, "#19b3a6") };
}
