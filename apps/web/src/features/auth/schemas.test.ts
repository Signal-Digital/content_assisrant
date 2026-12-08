import { describe, expect, it } from "vitest";
import { resetPasswordSchema, signUpSchema } from "./schemas";
import { authErrorMessage } from "./errors";

const valid = { fullName: "Alice", companyName: "Boulangerie", email: " Alice@Exemple.FR ", password: "motdepasse1", acceptTerms: "on" };

describe("inscription", () => {
  it("accepte un formulaire valide et normalise l'e-mail", () => {
    const r = signUpSchema.safeParse(valid);
    expect(r.success && r.data.email).toBe("alice@exemple.fr");
  });
  it("exige l'acceptation des conditions", () => {
    expect(signUpSchema.safeParse({ ...valid, acceptTerms: undefined }).success).toBe(false);
  });
  it.each(["court1", "sanschiffre", "12345678"])("refuse le mot de passe faible %s", (password) => {
    expect(signUpSchema.safeParse({ ...valid, password }).success).toBe(false);
  });
});

describe("réinitialisation", () => {
  it("exige deux mots de passe identiques", () => {
    expect(resetPasswordSchema.safeParse({ password: "motdepasse1", confirmPassword: "motdepasse2" }).success).toBe(false);
  });
});

describe("messages d'erreur", () => {
  it("traduit les identifiants invalides", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toMatch(/incorrect/);
  });
  it("ne divulgue pas le message technique", () => {
    expect(authErrorMessage({ message: "pg error at 10.0.0.1" })).not.toMatch(/10\.0/);
  });
});
