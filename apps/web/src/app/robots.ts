import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Moteurs de recherche : pages publiques seulement ; espaces privés et API exclus. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/admin",
        "/tableau-de-bord",
        "/idees",
        "/redaction",
        "/bibliotheque",
        "/studio-photo",
        "/studio-video",
        "/entreprise",
        "/abonnement",
        "/parametres",
        "/bienvenue",
        "/reinitialiser-mot-de-passe",
        "/verifier-email",
        "/compte-supprime",
        "/compte-suspendu",
      ],
    },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
