import { z } from "zod";

/**
 * Énumérations métier partagées (miroir des types Postgres).
 * AUCUN prix ni coût en crédits ici : ces valeurs vivent en base de données.
 */

export const socialPlatforms = ["instagram", "tiktok", "linkedin"] as const;
export const socialPlatformSchema = z.enum(socialPlatforms);
export type SocialPlatform = z.infer<typeof socialPlatformSchema>;

export const socialPlatformLabels: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
};

export const contentFormats = [
  "post_image",
  "carousel",
  "reel",
  "story",
  "video_short",
  "text_post",
  "article",
] as const;
export const contentFormatSchema = z.enum(contentFormats);
export type ContentFormat = z.infer<typeof contentFormatSchema>;

export const contentFormatLabels: Record<ContentFormat, string> = {
  post_image: "Publication avec image",
  carousel: "Carrousel",
  reel: "Reel",
  story: "Story",
  video_short: "Vidéo courte",
  text_post: "Publication texte",
  article: "Article",
};

export const orgRoles = ["owner", "admin", "member"] as const;
export type OrgRole = (typeof orgRoles)[number];

export const orgRoleLabels: Record<OrgRole, string> = {
  owner: "Propriétaire",
  admin: "Administrateur",
  member: "Membre",
};

export const platformRoles = ["user", "support", "admin"] as const;
export type PlatformRole = (typeof platformRoles)[number];

export const accessModes = ["none", "trial", "subscription", "included"] as const;
export type AccessMode = (typeof accessModes)[number];

export const accessModeLabels: Record<AccessMode, string> = {
  none: "Aucun accès",
  trial: "Essai",
  subscription: "Abonnement",
  included: "Inclus dans l'accompagnement",
};
