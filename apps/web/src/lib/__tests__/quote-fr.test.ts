import { describe, expect, it } from "vitest";
import { quoteFr } from "../utils";

describe("quoteFr", () => {
  it("ajoute des guillemets français", () => {
    expect(quoteFr("Bonjour à tous")).toBe("« Bonjour à tous »");
  });
  it("ne double pas des guillemets déjà présents", () => {
    expect(quoteFr("« Bonjour »")).toBe("« Bonjour »");
    expect(quoteFr('"Hello"')).toBe('"Hello"');
  });
  it("garde une accroche qui commence par une citation", () => {
    const hook = "« Je n'ai pas le temps de publier. » Regardez ce qu'on peut faire ⏱️";
    expect(quoteFr(hook)).toBe(hook);
  });
});
