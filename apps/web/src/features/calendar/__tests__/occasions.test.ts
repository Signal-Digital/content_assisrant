import { describe, expect, it } from "vitest";
import { easterSunday, occasionsBetween, occasionsOfYear } from "../occasions";

const find = (year: number, label: string) => occasionsOfYear(year).find((o) => o.label.startsWith(label))?.key;

describe("temps forts du calendrier français", () => {
  it("calcule Pâques", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
    expect(easterSunday(2024)).toBe("2024-03-31");
  });

  it("calcule les fêtes mobiles", () => {
    expect(find(2026, "Fête des mères")).toBe("2026-05-31");
    expect(find(2024, "Fête des mères")).toBe("2024-05-26");
    expect(find(2027, "Fête des mères")).toBe("2027-05-30");
    expect(find(2026, "Fête des pères")).toBe("2026-06-21");
    expect(find(2026, "Black Friday")).toBe("2026-11-27");
    expect(find(2026, "Ascension")).toBe("2026-05-14");
  });

  it("donne les temps forts d'une période, une semaine en avance", () => {
    const labels = occasionsBetween("2026-12-14", "2026-12-31").map((o) => o.key);
    expect(labels).toContain("2026-12-25");
    expect(labels).toContain("2027-01-01");
    expect(labels).not.toContain("2026-12-06");
  });
});
