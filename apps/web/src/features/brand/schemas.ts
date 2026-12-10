import { z } from "zod";
import { brandTones, marketingGoals, socialPlatforms } from "@content-assistant/shared";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} caractères maximum.`)
    .transform((v) => (v === "" ? null : v));

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Couleur invalide (format attendu : #1A2B3C).")
  .transform((v) => v.toLowerCase());

export const brandSections = ["entreprise", "clientele", "style", "identite"] as const;
export type BrandSection = (typeof brandSections)[number];

export const brandSectionSchemas = {
  entreprise: z.object({
    business_name: z.string().trim().min(1, "Indiquez le nom de votre entreprise.").max(120, "120 caractères maximum."),
    sector: optionalText(120, "Secteur"),
    location: optionalText(120, "Ville ou zone"),
    description: optionalText(2000, "Description"),
  }),
  clientele: z.object({
    products_services: optionalText(3000, "Produits et services"),
    target_audience: optionalText(2000, "Clientèle"),
    marketing_goals: z.array(z.enum(marketingGoals)).max(10),
  }),
  style: z.object({
    tone: z.enum(brandTones).nullable(),
    tone_notes: optionalText(1000, "Précisions"),
    social_networks: z.array(z.enum(socialPlatforms)),
    no_face_camera: z.boolean(),
  }),
  identite: z.object({
    colors: z.object({ primary: hexColor, secondary: hexColor, accent: hexColor }),
  }),
} as const;

/** Extrait et valide les champs d'une section depuis un FormData. */
export function parseBrandSection(section: BrandSection, formData: FormData) {
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v : "";
  };
  const raw: Record<BrandSection, unknown> = {
    entreprise: {
      business_name: get("business_name"),
      sector: get("sector"),
      location: get("location"),
      description: get("description"),
    },
    clientele: {
      products_services: get("products_services"),
      target_audience: get("target_audience"),
      marketing_goals: formData.getAll("marketing_goals"),
    },
    style: {
      tone: get("tone") || null,
      tone_notes: get("tone_notes"),
      social_networks: formData.getAll("social_networks"),
      no_face_camera: formData.get("no_face_camera") === "on",
    },
    identite: {
      colors: { primary: get("color_primary"), secondary: get("color_secondary"), accent: get("color_accent") },
    },
  };
  return brandSectionSchemas[section].safeParse(raw[section]);
}

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export const DEFAULT_COLORS = { primary: "#0b1f3a", secondary: "#ffffff", accent: "#19b3a6" };

/** Le logo doit être rangé dans le dossier de l'entreprise : {orgId}/logo-xxx.ext */
export function isValidLogoPath(path: string, organizationId: string): boolean {
  return new RegExp(`^${organizationId}/logo-[a-z0-9-]{1,60}\\.(png|jpg|jpeg|webp)$`).test(path);
}
