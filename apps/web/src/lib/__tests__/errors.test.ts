import { describe, expect, it } from "vitest";
import { AppError, GENERIC_ERROR_MESSAGE, toActionError } from "@/lib/errors";

describe("toActionError", () => {
  it("renvoie le message utilisateur d'une AppError", () => {
    const result = toActionError(new AppError("INSUFFICIENT_CREDITS", "Crédits insuffisants."));
    expect(result).toEqual({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Crédits insuffisants." } });
  });

  it("masque les détails techniques des erreurs inattendues", () => {
    const result = toActionError(new Error("connexion base refusée 10.0.0.3"));
    expect(result).toEqual({ ok: false, error: { code: "INTERNAL_ERROR", message: GENERIC_ERROR_MESSAGE } });
  });
});
