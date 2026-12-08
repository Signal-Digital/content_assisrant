import { describe, expect, it } from "vitest";
import { composePostText, ideasFormSchema, postEditSchema, postFormSchema } from "../schemas";

const key = "6f1c1d1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f";

describe("formulaires du générateur", () => {
  it("les listes vides signifient « au choix »", () => {
    const r = ideasFormSchema.parse({ idempotency_key: key, platform: "", objective: "", theme: "  " });
    expect(r).toEqual({ idempotency_key: key, platform: undefined, objective: undefined, theme: undefined });
  });

  it("refuse une clé d'idempotence absente ou un sujet trop court", () => {
    expect(ideasFormSchema.safeParse({ idempotency_key: "x" }).success).toBe(false);
    const r = postFormSchema.safeParse({ idempotency_key: key, platform: "instagram", subject: "court" });
    expect(r.success).toBe(false);
  });

  it("nettoie les hashtags saisis", () => {
    const r = postEditSchema.parse({
      id: key, title: "T", hook: "", body: "", cta: "", hashtags: "#lyon, patisserie  #lyon", status: "draft",
    });
    expect(r.hashtags).toEqual(["lyon", "patisserie"]);
    expect(postEditSchema.safeParse({ id: key, title: "T", hook: "", body: "", cta: "", hashtags: "#a-b", status: "final" }).success).toBe(false);
  });

  it("assemble le texte publié dans l'ordre", () => {
    expect(composePostText({ hook: "Accroche", body: "Corps", cta: "", hashtags: ["lyon"] })).toBe("Accroche\n\nCorps\n\n#lyon");
  });
});
