import { describe, expect, it } from "vitest";
import {
  clipOffsets,
  cueAt,
  defaultVideoState,
  fadeAmount,
  locate,
  totalDuration,
  validateForExport,
  videoBitrateFor,
  videoStateSchema,
  type Clip,
  type VideoState,
} from "../edit-state";

const colors = { primary: "#0b1f3a", secondary: "#ffffff", accent: "#14b8a6" };
const clip = (id: number, trimStart: number, trimEnd: number): Clip => ({
  id: `00000000-0000-4000-8000-00000000000${id}`,
  name: `clip${id}.mp4`,
  size: 1000,
  lastModified: 0,
  duration: 20,
  width: 1920,
  height: 1080,
  hasAudio: true,
  trimStart,
  trimEnd,
  muted: false,
});
const state = (clips: Clip[]): VideoState => ({ ...defaultVideoState(colors), clips });

describe("ligne de temps", () => {
  const s = state([clip(1, 2, 6), clip(2, 0, 3)]);

  it("additionne les durées découpées", () => {
    expect(totalDuration(s)).toBe(7);
    expect(clipOffsets(s.clips)).toEqual([0, 4]);
  });

  it("retrouve le clip et l'instant d'origine", () => {
    expect(locate(s, 0)).toEqual({ index: 0, sourceTime: 2, local: 0 });
    expect(locate(s, 3.5)).toMatchObject({ index: 0, sourceTime: 5.5 });
    expect(locate(s, 4)).toMatchObject({ index: 1, sourceTime: 0 });
    expect(locate(s, 99)).toMatchObject({ index: 1, sourceTime: 3 });
  });

  it("fondu au noir entre deux clips, pas au début ni à la fin", () => {
    expect(fadeAmount(s, 0)).toBe(0);
    expect(fadeAmount(s, 3.99)).toBeGreaterThan(0.9);
    expect(fadeAmount(s, 4.01)).toBeGreaterThan(0.9);
    expect(fadeAmount(s, 2)).toBe(0);
    expect(fadeAmount(s, 6.99)).toBe(0);
    expect(fadeAmount({ ...s, transition: "none" }, 3.99)).toBe(0);
  });

  it("trouve le sous-titre affiché", () => {
    const cues = [{ start: 0, end: 1, text: "a" }, { start: 1.5, end: 2, text: "b" }];
    expect(cueAt(cues, 0.5)?.text).toBe("a");
    expect(cueAt(cues, 1.2)).toBeNull();
    expect(cueAt(cues, 1.5)?.text).toBe("b");
  });
});

describe("export", () => {
  it("vise un fichier de moins de 50 Mo", () => {
    for (const d of [5, 30, 60, 120, 180]) {
      const bytes = ((videoBitrateFor(d) + 128_000) * d) / 8;
      expect(bytes).toBeLessThan(50 * 1024 * 1024);
    }
    expect(videoBitrateFor(10)).toBe(8_000_000);
  });

  it("refuse un montage vide, un clip trop court ou trop long au total", () => {
    expect(validateForExport(state([]))).toMatch(/au moins une vidéo/);
    expect(validateForExport(state([clip(1, 0, 0.2)]))).toMatch(/trop court/);
    const long = Array.from({ length: 10 }, (_, i) => ({ ...clip(i, 0, 19), duration: 20 }));
    expect(validateForExport(state(long))).toMatch(/dépasse 3 minutes/);
    expect(validateForExport(state([clip(1, 0, 5)]))).toBeNull();
  });

  it("l'état par défaut est valide", () => {
    expect(videoStateSchema.safeParse(defaultVideoState(colors)).success).toBe(true);
  });
});
