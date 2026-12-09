import type { MetadataRoute } from "next";
import { LEGAL, LEGAL_PAGES } from "@/config/legal";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Plan du site : les pages publiques que Google peut référencer. */
export default function sitemap(): MetadataRoute.Sitemap {
  const legalDate = LEGAL.effectiveDate ? new Date(LEGAL.effectiveDate) : undefined;
  return [
    { url: `${SITE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/inscription`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE}/connexion`, changeFrequency: "yearly", priority: 0.5 },
    ...LEGAL_PAGES.map((p) => ({
      url: `${SITE}${p.href}`,
      lastModified: legalDate,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
