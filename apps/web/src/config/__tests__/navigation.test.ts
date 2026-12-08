import { describe, expect, it } from "vitest";
import { allNavItems } from "@/config/navigation";

describe("navigation", () => {
  it("contient tous les modules du MVP", () => {
    const hrefs = allNavItems.map((i) => i.href);
    for (const href of [
      "/tableau-de-bord",
      "/idees",
      "/redaction",
      "/studio-photo",
      "/studio-video",
      "/bibliotheque",
      "/entreprise",
      "/abonnement",
      "/parametres",
    ]) {
      expect(hrefs).toContain(href);
    }
  });

  it("n'a pas de doublon", () => {
    const hrefs = allNavItems.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
