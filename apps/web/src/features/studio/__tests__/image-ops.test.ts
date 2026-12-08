import { describe, expect, it } from "vitest";
import { applyAdjustments, autoEnhance, computeCrop, fitWithin, luminanceHistogram, sharpen } from "../image-ops";
import { applyTemplate, brandColorsOf, defaultEditState, editStateSchema, readableOn } from "../edit-state";
import { isValidPhotoPath } from "../schemas";

describe("recadrage", () => {
  it("photo paysage en carré : toute la hauteur, centrée", () => {
    const c = computeCrop(4000, 3000, 1080, 1080, 1, 0.5, 0.5);
    expect(c).toMatchObject({ sw: 3000, sh: 3000, sx: 500, sy: 0 });
  });
  it("photo portrait en 9:16 : toute la hauteur possible", () => {
    const c = computeCrop(3000, 4000, 1080, 1920, 1, 0.5, 0.5);
    expect(c.sh).toBe(4000);
    expect(c.sw).toBeCloseTo(2250);
  });
  it("le zoom réduit la zone et le centre reste dans la photo", () => {
    const c = computeCrop(4000, 3000, 1080, 1080, 2, 0, 1);
    expect(c.sw).toBe(1500);
    expect(c.sx).toBe(0);
    expect(c.sy).toBe(1500);
  });
});

describe("retouches", () => {
  const px = () => new Uint8ClampedArray([100, 150, 200, 255]);
  it("inchangé à 100 %", () => {
    const d = px();
    applyAdjustments(d, { brightness: 100, contrast: 100, saturation: 100 });
    expect([...d]).toEqual([100, 150, 200, 255]);
  });
  it("luminosité +20 %", () => {
    const d = px();
    applyAdjustments(d, { brightness: 120, contrast: 100, saturation: 100 });
    expect([...d]).toEqual([120, 180, 240, 255]);
  });
  it("saturation 0 = noir et blanc", () => {
    const d = px();
    applyAdjustments(d, { brightness: 100, contrast: 100, saturation: 0 });
    expect(d[0]).toBe(d[1]);
    expect(d[1]).toBe(d[2]);
  });
  it("la netteté accentue un point isolé et ne touche pas une zone unie", () => {
    const w = 3, h = 3;
    const flat = new Uint8ClampedArray(w * h * 4).fill(100);
    expect([...sharpen(flat, w, h, 100)]).toEqual([...flat]);
    const spot = new Uint8ClampedArray(flat);
    spot[4 * 4] = 150;
    expect(sharpen(spot, w, h, 100)[4 * 4]).toBeGreaterThan(150);
  });
  it("l'amélioration automatique éclaircit une photo sombre et peu contrastée", () => {
    const d = new Uint8ClampedArray(400 * 4);
    for (let i = 0; i < 400; i++) d.set([40 + (i % 40), 40 + (i % 40), 40 + (i % 40), 255], i * 4);
    const a = autoEnhance(luminanceHistogram(d, 1));
    expect(a.brightness).toBeGreaterThan(100);
    expect(a.contrast).toBeGreaterThan(100);
  });
  it("réduction aux dimensions maximales", () => {
    expect(fitWithin(8000, 6000, 4096)).toEqual({ w: 4096, h: 3072 });
    expect(fitWithin(800, 600, 4096)).toEqual({ w: 800, h: 600 });
  });
});

describe("état d'édition et gabarits", () => {
  const colors = brandColorsOf({ primary: "#0b1f3a", secondary: "#f5f0e6", accent: "#19b3a6" });
  it("l'état par défaut est valide", () => {
    expect(editStateSchema.safeParse(defaultEditState(colors)).success).toBe(true);
  });
  it("un gabarit applique les couleurs de la marque avec un texte lisible", () => {
    const s = applyTemplate(defaultEditState(colors), "citation", colors, true);
    expect(s.text.backgroundColor).toBe("#f5f0e6");
    expect(s.text.color).toBe("#0b1f3a");
    expect(s.logo.enabled).toBe(true);
    expect(readableOn("#0b1f3a")).toBe("#ffffff");
  });
  it("couleurs invalides remplacées par la charte par défaut", () => {
    expect(brandColorsOf({ primary: "rouge" }).primary).toBe("#0b1f3a");
  });
  it("chemins de stockage limités au dossier de l'entreprise", () => {
    const org = "11111111-2222-3333-4444-555555555555";
    const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    expect(isValidPhotoPath(`${org}/${id}.jpg`, org)).toBe(true);
    expect(isValidPhotoPath(`${org}/thumbs/${id}.jpg`, org)).toBe(true);
    expect(isValidPhotoPath(`autre/${id}.jpg`, org)).toBe(false);
    expect(isValidPhotoPath(`${org}/../${id}.jpg`, org)).toBe(false);
  });
});
