import { describe, expect, it } from "vitest";
import { dailyConsumption, niceMax, toDayKey } from "../consumption";

describe("dailyConsumption", () => {
  const now = new Date("2026-12-09T10:00:00Z");

  it("renvoie 30 jours consécutifs se terminant aujourd'hui", () => {
    const points = dailyConsumption([], now);
    expect(points).toHaveLength(30);
    expect(points.at(-1)!.day).toBe("2026-12-09");
    expect(points[0]!.day).toBe("2026-11-10");
    expect(points.every((p) => p.credits === 0)).toBe(true);
  });

  it("additionne les crédits du même jour (heure de Paris)", () => {
    const points = dailyConsumption(
      [
        { credits: 3, created_at: "2026-12-08T08:00:00Z" },
        { credits: 2, created_at: "2026-12-08T22:30:00Z" }, // 23 h 30 à Paris : même jour
        { credits: 4, created_at: "2026-12-08T23:30:00Z" }, // 0 h 30 à Paris : lendemain
      ],
      now,
    );
    expect(points.find((p) => p.day === "2026-12-08")!.credits).toBe(5);
    expect(points.find((p) => p.day === "2026-12-09")!.credits).toBe(4);
  });

  it("ignore les opérations plus anciennes que la période", () => {
    const points = dailyConsumption([{ credits: 9, created_at: "2026-10-01T12:00:00Z" }], now);
    expect(points.reduce((s, p) => s + p.credits, 0)).toBe(0);
  });

  it("gère le passage à l'heure d'hiver sans sauter de jour", () => {
    const points = dailyConsumption([], new Date("2026-11-05T12:00:00Z"));
    const days = new Set(points.map((p) => p.day));
    expect(days.size).toBe(30);
    expect(days.has("2026-10-25")).toBe(true);
  });
});

describe("niceMax", () => {
  it("arrondit à une graduation lisible", () => {
    expect(niceMax(0)).toBe(4);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(23)).toBe(25);
    expect(niceMax(120)).toBe(200);
  });
  it("toDayKey suit le fuseau de Paris", () => {
    expect(toDayKey(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
  });
});
