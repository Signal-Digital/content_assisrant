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
  trial: "Essai gratuit",
  subscription: "Abonnement",
  included: "Inclus dans l'accompagnement",
};

export const marketingGoals = [
  "visibility",
  "new_clients",
  "sales",
  "loyalty",
  "local_presence",
  "expertise",
  "events",
  "recruitment",
] as const;
export type MarketingGoal = (typeof marketingGoals)[number];

export const marketingGoalLabels: Record<MarketingGoal, string> = {
  visibility: "Se faire connaître",
  new_clients: "Attirer de nouveaux clients",
  sales: "Vendre davantage",
  loyalty: "Fidéliser mes clients",
  local_presence: "Être visible localement",
  expertise: "Montrer mon savoir-faire",
  events: "Promouvoir un événement",
  recruitment: "Recruter",
};

export const brandTones = ["warm", "professional", "dynamic", "expert", "premium", "playful"] as const;
export type BrandTone = (typeof brandTones)[number];

export const brandToneLabels: Record<BrandTone, { label: string; example: string }> = {
  warm: { label: "Chaleureux et proche", example: "« Venez découvrir nos nouveautés, on vous attend avec le sourire ! »" },
  professional: { label: "Professionnel et rassurant", example: "« Notre équipe vous accompagne à chaque étape de votre projet. »" },
  dynamic: { label: "Dynamique et enthousiaste", example: "« Grosse nouveauté cette semaine, vous allez adorer ! »" },
  expert: { label: "Expert et pédagogique", example: "« 3 conseils pour bien choisir votre… »" },
  premium: { label: "Haut de gamme et élégant", example: "« Une création d'exception, pensée dans les moindres détails. »" },
  playful: { label: "Humoristique et décalé", example: "« Lundi matin ? Rien qu'un bon croissant ne puisse réparer. »" },
};

export const sectorSuggestions = [
  "Boulangerie, pâtisserie",
  "Restaurant, café",
  "Commerce de proximité",
  "Coiffure, esthétique, bien-être",
  "Artisan du bâtiment",
  "Garage, automobile",
  "Fleuriste",
  "Mode, prêt-à-porter",
  "Immobilier",
  "Santé, paramédical",
  "Sport, coaching",
  "Services aux entreprises",
  "Hôtellerie, tourisme",
  "Artisanat d'art",
] as const;

export const postStatuses = ["draft", "final", "scheduled", "published"] as const;
export type PostStatus = (typeof postStatuses)[number];

export const postStatusLabels: Record<PostStatus, string> = {
  draft: "Brouillon",
  final: "Finalisée",
  scheduled: "Programmée",
  published: "Publiée",
};

export const subscriptionStatusLabels: Record<string, string> = {
  trialing: "Période d'essai",
  active: "Actif",
  past_due: "Paiement en retard",
  canceled: "Résilié",
  unpaid: "Impayé",
  incomplete: "Paiement à finaliser",
  paused: "En pause",
};
