import { describe, expect, it } from "vitest";
import { planCount, plannableDays, addDays, calendarDayOf, dayKeyOf, isDayKey, monthGrid, monthLabel, parseMonth, scheduledValue, shiftMonth, weekOf } from "../dates";

describe("dates du calendrier", () => {
  it("donne le jour à l'heure de Paris", () => {
    expect(dayKeyOf("2026-12-12T23:30:00Z")).toBe("2026-12-13");
    expect(dayKeyOf("2026-07-01T21:59:00Z")).toBe("2026-07-01");
    expect(dayKeyOf(scheduledValue("2026-03-29"))).toBe("2026-03-29");
  });

  it("valide une date", () => {
    expect(isDayKey("2026-12-31")).toBe(true);
    expect(isDayKey("2026-02-30")).toBe(false);
    expect(isDayKey("31/12/2026")).toBe(false);
  });

  it("calcule la semaine du lundi au dimanche", () => {
    expect(weekOf("2026-12-12")).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(weekOf("2026-12-14")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("construit la grille du mois", () => {
    const grid = monthGrid({ year: 2026, month: 12 });
    expect(grid[0]![0]).toBe("2026-11-30");
    expect(grid.at(-1)![6]).toBe("2027-01-03");
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });

  it("lit le mois demandé, sinon le mois courant", () => {
    expect(parseMonth("2027-01", "2026-12-12")).toEqual({ year: 2027, month: 1 });
    expect(parseMonth("2027-13", "2026-12-12")).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(monthLabel({ year: 2026, month: 12 })).toBe("Décembre 2026");
  });

  it("place une publication à sa date prévue, sinon à sa date de publication", () => {
    expect(calendarDayOf({ scheduled_for: scheduledValue("2026-12-20"), published_at: null })).toBe("2026-12-20");
    expect(calendarDayOf({ scheduled_for: null, published_at: "2026-12-10T08:00:00Z" })).toBe("2026-12-10");
    expect(calendarDayOf({ scheduled_for: null, published_at: null })).toBeNull();
  });
});

describe("plan du mois", () => {
  it("ne propose que les jours à venir du mois", () => {
    const days = plannableDays({ year: 2026, month: 12 }, "2026-12-12");
    expect(days[0]).toBe("2026-12-13");
    expect(days.at(-1)).toBe("2026-12-31");
    expect(plannableDays({ year: 2026, month: 11 }, "2026-12-12")).toEqual([]);
    expect(plannableDays({ year: 2027, month: 1 }, "2026-12-12")).toHaveLength(31);
  });

  it("calcule le nombre de publications selon l'objectif", () => {
    expect(planCount(31, 3)).toBe(13);
    expect(planCount(19, null)).toBe(8);
    expect(planCount(2, 1)).toBe(2);
    expect(planCount(31, 14)).toBe(20);
    expect(planCount(0, 3)).toBe(0);
  });
});
