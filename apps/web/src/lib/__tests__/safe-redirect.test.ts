import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-redirect";
import { isGuestOnlyPath, isProtectedPath } from "@/lib/route-access";

describe("safeNextPath", () => {
  it("accepte un chemin interne", () => {
    expect(safeNextPath("/idees?x=1")).toBe("/idees?x=1");
  });
  it.each(["https://pirate.example", "//pirate.example", "/\\pirate.example", "javascript:alert(1)", "/a\nb", 42, undefined])(
    "refuse %s",
    (value) => {
      expect(safeNextPath(value)).toBe("/tableau-de-bord");
    },
  );
});

describe("règles d'accès", () => {
  it("protège l'espace client", () => {
    expect(isProtectedPath("/tableau-de-bord")).toBe(true);
    expect(isProtectedPath("/entreprise/logo")).toBe(true);
    expect(isProtectedPath("/bienvenue")).toBe(true);
  });
  it("laisse publiques les pages d'accueil et d'authentification", () => {
    for (const p of ["/", "/connexion", "/inscription", "/mot-de-passe-oublie", "/auth/confirm", "/tableau-de-bordx"]) {
      expect(isProtectedPath(p)).toBe(false);
    }
  });
  it("réserve la connexion aux visiteurs", () => {
    expect(isGuestOnlyPath("/connexion")).toBe(true);
    expect(isGuestOnlyPath("/reinitialiser-mot-de-passe")).toBe(false);
  });
});
