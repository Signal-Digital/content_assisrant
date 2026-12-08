/**
 * Informations légales de l'éditeur — UN SEUL endroit à compléter.
 * Tant qu'un champ vaut null, les pages légales affichent « à compléter » et la liste
 * de contrôle du lancement (LAUNCH_CHECKLIST.md) le signale.
 */
export const LEGAL = {
  /** Nom de l'entreprise ou, pour une entreprise individuelle, prénom et nom. */
  editorName: null as string | null,
  /** Ex. « Entrepreneur individuel (micro-entreprise) ». */
  legalForm: null as string | null,
  siret: null as string | null,
  /** Adresse postale (ou adresse de domiciliation). */
  address: null as string | null,
  /** Responsable de la publication (souvent la même personne). */
  publicationDirector: null as string | null,
  /** Adresse de contact affichée, ex. contact@getbrio.fr */
  contactEmail: null as string | null,
  /** Date d'entrée en vigueur des conditions (AAAA-MM-JJ). */
  effectiveDate: null as string | null,
  /** Franchise en base de TVA (art. 293 B du CGI) : choix confirmé en Phase 8. */
  vatExempt: true,
};

export const legalMissing = (Object.keys(LEGAL) as (keyof typeof LEGAL)[]).filter((k) => LEGAL[k] === null);

export const LEGAL_PAGES = [
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/conditions", label: "Conditions générales" },
  { href: "/confidentialite", label: "Confidentialité et cookies" },
] as const;
