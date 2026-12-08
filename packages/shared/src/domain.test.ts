import { describe, expect, it } from "vitest";
import { contentFormats, contentFormatLabels, socialPlatformSchema, socialPlatforms, socialPlatformLabels } from "./domain";

describe("énumérations métier", () => {
  it("chaque réseau social a un libellé français", () => {
    for (const p of socialPlatforms) expect(socialPlatformLabels[p]).toBeTruthy();
  });

  it("chaque format a un libellé français", () => {
    for (const f of contentFormats) expect(contentFormatLabels[f]).toBeTruthy();
  });

  it("refuse un réseau non pris en charge", () => {
    expect(socialPlatformSchema.safeParse("facebook").success).toBe(false);
    expect(socialPlatformSchema.safeParse("tiktok").success).toBe(true);
  });
});
