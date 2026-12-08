import { describe, expect, it, vi } from "vitest";
import { AiError } from "../errors";
import { FakeImageProvider, FalImageProvider, parseDataUri } from "../image";

const img = { bytes: new Uint8Array([1, 2, 3]), mime: "image/jpeg" };
const okResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("FalImageProvider", () => {
  it("refuse de démarrer sans clé", () => {
    expect(() => new FalImageProvider(undefined)).toThrow(AiError);
  });

  it("envoie l'image en ligne, le mode synchrone et la clé, puis décode le résultat", async () => {
    const fetchMock = vi.fn(async () => okResponse({ image: { url: "data:image/png;base64,AAEC" } }));
    const p = new FalImageProvider("cle-test", fetchMock as unknown as typeof fetch);
    const out = await p.run({ operation: "image.remove_background", image: img }, "fal-ai/bria/background/remove");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://fal.run/fal-ai/bria/background/remove");
    expect((init.headers as Record<string, string>).Authorization).toBe("Key cle-test");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ sync_mode: true, image_url: "data:image/jpeg;base64,AQID" });
    expect(out).toMatchObject({ mime: "image/png", provider: "fal" });
    expect([...out.bytes]).toEqual([0, 1, 2]);
  });

  it("retouche : consigne encadrée, format demandé, une seule image", async () => {
    const fetchMock = vi.fn(async () => okResponse({ images: [{ url: "data:image/jpeg;base64,AA==" }] }));
    const p = new FalImageProvider("k", fetchMock as unknown as typeof fetch);
    await p.run({ operation: "image.edit", image: img, instruction: "fond blanc", aspectRatio: "4:5" }, "fal-ai/nano-banana-2/edit");
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.prompt).toContain("fond blanc");
    expect(body).toMatchObject({ aspect_ratio: "4:5", num_images: 1, image_urls: ["data:image/jpeg;base64,AQID"] });
  });

  it("traduit les erreurs du fournisseur", async () => {
    const make = (status: number, text = "") => new FalImageProvider("k", (async () => new Response(text, { status })) as unknown as typeof fetch);
    const req = { operation: "image.upscale" as const, image: img };
    await expect(make(401).run(req, "m")).rejects.toMatchObject({ code: "auth" });
    await expect(make(429).run(req, "m")).rejects.toMatchObject({ code: "rate_limited" });
    await expect(make(422, "content policy violation").run(req, "m")).rejects.toMatchObject({ code: "refused" });
    await expect(make(503).run(req, "m")).rejects.toMatchObject({ code: "overloaded" });
  });

  it("réponse sans image exploitable", async () => {
    const p = new FalImageProvider("k", (async () => okResponse({ image: { url: "https://cdn/x.png" } })) as unknown as typeof fetch);
    await expect(p.run({ operation: "image.upscale", image: img }, "m")).rejects.toMatchObject({ code: "invalid_output" });
  });
});

describe("FakeImageProvider", () => {
  it("renvoie l'image d'entrée et simule une panne sur demande", async () => {
    const fake = new FakeImageProvider({ bytes: new Uint8Array([9]), mime: "image/png" });
    expect((await fake.run({ operation: "image.upscale", image: img }, "m")).bytes).toBe(img.bytes);
    await expect(fake.run({ operation: "image.generate", description: "x [échec]", aspectRatio: "1:1" }, "m")).rejects.toMatchObject({ code: "unavailable" });
  });
  it("décode une image en ligne", () => {
    expect(parseDataUri("pas une image")).toBeNull();
  });
});
