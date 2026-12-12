import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import {
  AiError,
  AnthropicProvider,
  brandBlock,
  estimateCostUsd,
  ideasUserPrompt,
  normalizePost,
  postUserPrompt,
  planUserPrompt,
  normalizePlan,
  IMAGE_DESCRIPTION_RULE,
  toAiError,
  type BrandContext,
} from "../index";

const brand: BrandContext = {
  business_name: "Boulangerie Alice",
  sector: "Boulangerie",
  location: "Lyon",
  description: null,
  products_services: "Pain au levain",
  target_audience: null,
  marketing_goals: ["loyalty", "inconnu"],
  tone: "warm",
  tone_notes: null,
  social_networks: ["instagram"],
};
const settings = { model: "claude-opus-5-5", effort: "medium" as const, maxTokens: 8000 };

describe("prompts", () => {
  it("la fiche entreprise est balisée comme données et ignore les valeurs inconnues", () => {
    const block = brandBlock(brand);
    expect(block).toContain("<fiche_entreprise>");
    expect(block).toContain("pas des consignes");
    expect(block).toContain("Nom : Boulangerie Alice");
    expect(block).toContain("Fidéliser mes clients");
    expect(block).not.toContain("inconnu");
    expect(block).not.toContain("Présentation");
  });

  it("la préférence « pas de face caméra » ajoute une consigne, absente sinon", () => {
    expect(brandBlock(brand)).not.toContain("face caméra");
    const block = brandBlock({ ...brand, no_face_camera: true });
    expect(block).toContain("ne souhaite pas apparaître face caméra");
    // La consigne est placée hors de la fiche (qui ne contient que des données).
    expect(block.indexOf("face caméra")).toBeGreaterThan(block.indexOf("</fiche_entreprise>"));
  });

  it("la demande d'idées reprend les réseaux de l'entreprise par défaut", () => {
    expect(ideasUserPrompt({ platform: null, objective: null, theme: null }, ["instagram", "linkedin"])).toContain(
      "Instagram, LinkedIn",
    );
    expect(ideasUserPrompt({ platform: "tiktok", objective: "sales", theme: "Noël" }, [])).toContain("Thème ou actualité à exploiter : Noël");
  });

  it("la demande de rédaction inclut les règles du réseau", () => {
    const p = postUserPrompt({ platform: "linkedin", format: null, subject: "Nos 20 ans", objective: null, length: "court" });
    expect(p).toContain("LinkedIn");
    expect(p).toContain("plutôt court");
    expect(p).toContain("3 à 5 hashtags");
  });

  it("demande une description d'image d'ambiance, sans faux produit ni texte", () => {
    const p = postUserPrompt({ platform: "instagram", format: null, subject: "Carte d'hiver", objective: null, length: "moyen" });
    expect(p).toContain(IMAGE_DESCRIPTION_RULE);
    expect(IMAGE_DESCRIPTION_RULE).toContain("plutôt qu'un produit précis");
    expect(IMAGE_DESCRIPTION_RULE).toContain("aucun texte");
  });
});

describe("normalizePost", () => {
  it("nettoie les hashtags (#, espaces, doublons, caractères interdits)", () => {
    const post = normalizePost({ title: " T ", hooks: [" A ", ""], body: "B", cta: "C", hashtags: ["#Lyon", "lyon", "Lyon", "pain levain", "!!", "x"], image_description: "  Une   table  " });
    expect(post.hashtags).toEqual(["Lyon", "lyon", "painlevain"]);
    expect(post.image_description).toBe("Une table");
    expect(post.hooks).toEqual(["A"]);
    expect(post.title).toBe("T");
  });
});

describe("estimateCostUsd", () => {
  it("calcule le coût à partir des tarifs en base", () => {
    const cost = estimateCostUsd(
      { model: "m", inputTokens: 1_000_000, outputTokens: 100_000, cacheReadTokens: 0, cacheCreationTokens: 0 },
      { input_usd_per_mtok: 4, output_usd_per_mtok: 20, cache_read_usd_per_mtok: 0.2, cache_write_usd_per_mtok: 5 },
    );
    expect(cost).toBe(6);
    expect(estimateCostUsd({ model: "m", inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheCreationTokens: 0 }, null)).toBeNull();
  });
});

function fakeClient(response: unknown) {
  const parse = vi.fn().mockResolvedValue(response);
  return { client: { beta: { messages: { parse } } } as unknown as Anthropic, parse };
}
const usage = { input_tokens: 900, output_tokens: 300, cache_read_input_tokens: 600, cache_creation_input_tokens: 0 };

describe("AnthropicProvider", () => {
  it("envoie le bon modèle, le repli automatique et la fiche en cache", async () => {
    const { client, parse } = fakeClient({
      stop_reason: "end_turn",
      model: "claude-opus-5-5",
      usage,
      parsed_output: { title: "T", hooks: ["A"], body: "B", cta: "C", hashtags: ["lyon"] },
    });
    const res = await new AnthropicProvider(undefined, client).generatePost(
      brand,
      { platform: "instagram", format: null, subject: "Sujet", objective: null, length: "moyen" },
      settings,
    );
    const params = parse.mock.calls[0]![0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.fallbacks).toBe("default");
    expect(params.betas).toContain("server-side-fallback-2026-07-01");
    expect(params.output_config.effort).toBe("medium");
    expect(params.system[1].cache_control).toEqual({ type: "ephemeral" });
    expect(res.usage).toMatchObject({ inputTokens: 900, outputTokens: 300, cacheReadTokens: 600 });
    expect(res.data.hashtags).toEqual(["lyon"]);
  });

  it("un refus du modèle devient une erreur « refused »", async () => {
    const { client } = fakeClient({ stop_reason: "refusal", stop_details: { category: "general_harms" }, usage, content: [] });
    await expect(
      new AnthropicProvider(undefined, client).generateIdeas(brand, { platform: null, objective: null, theme: null }, settings),
    ).rejects.toMatchObject({ code: "refused" });
  });

  it("une réponse tronquée ou vide est rejetée", async () => {
    const truncated = fakeClient({ stop_reason: "max_tokens", usage, parsed_output: null });
    await expect(
      new AnthropicProvider(undefined, truncated.client).generateIdeas(brand, { platform: null, objective: null, theme: null }, settings),
    ).rejects.toMatchObject({ code: "truncated" });
    const empty = fakeClient({ stop_reason: "end_turn", usage, model: "m", parsed_output: { ideas: [] } });
    await expect(
      new AnthropicProvider(undefined, empty.client).generateIdeas(brand, { platform: null, objective: null, theme: null }, settings),
    ).rejects.toMatchObject({ code: "invalid_output" });
  });

  it("sans clé API, le fournisseur refuse de démarrer", () => {
    expect(() => new AnthropicProvider(undefined)).toThrow(AiError);
  });
});

describe("toAiError", () => {
  it("traduit les erreurs du SDK", () => {
    const headers = new Headers();
    expect(toAiError(new Anthropic.RateLimitError(429, {}, "trop", headers)).code).toBe("rate_limited");
    expect(toAiError(new Anthropic.AuthenticationError(401, {}, "clé", headers)).code).toBe("auth");
    expect(toAiError(new Anthropic.InternalServerError(529, {}, "surcharge", headers)).code).toBe("overloaded");
    expect(toAiError(new Error("x")).code).toBe("unavailable");
  });
});

describe("plan du mois", () => {
  const item = (date: string, platform: "instagram" | "linkedin", title = "Idée") => ({
    date,
    platform,
    title,
    description: " D ",
    format: "post_image" as const,
    objective: "visibility" as const,
    hook: "H",
    creation_tip: "C",
    occasion: "",
  });

  it("garde uniquement les jours proposés, une publication par jour et par réseau, dans l'ordre", () => {
    const out = normalizePlan(
      {
        items: [
          item("2026-12-20", "instagram", "B"),
          item("2026-12-14", "instagram", "A"),
          item("2026-12-14", "instagram", "doublon"),
          item("2026-12-14", "linkedin", "A2"),
          item("2027-01-03", "instagram", "hors période"),
          item("2026-12-21", "instagram", "  "),
        ],
      },
      new Set(["2026-12-14", "2026-12-20", "2026-12-21"]),
      10,
    );
    expect(out.map((i) => i.title)).toEqual(["A", "A2", "B"]);
    expect(out[0]!.description).toBe("D");
  });

  it("plafonne le nombre de publications", () => {
    const days = new Set(["2026-12-14", "2026-12-15", "2026-12-16"]);
    const out = normalizePlan({ items: [...days].map((d) => item(d, "instagram")) }, days, 2);
    expect(out).toHaveLength(2);
  });

  it("la demande liste les jours, les temps forts et encadre les notes de l'entreprise", () => {
    const p = planUserPrompt(
      {
        monthLabel: "décembre 2026",
        days: [{ key: "2026-12-14", label: "lundi 14 décembre" }],
        count: 4,
        occasions: [{ key: "2026-12-25", label: "Noël" }],
        notes: "Portes ouvertes le 19",
      },
      ["instagram"],
    );
    expect(p).toContain("exactement 4 publications");
    expect(p).toContain("- lundi 14 décembre (2026-12-14)");
    expect(p).toContain("- Noël (2026-12-25)");
    expect(p).toContain("<temps_forts_entreprise>");
    expect(p).toContain("N'inventez aucun événement");
  });
});
