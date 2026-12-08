/** Agrégation de la consommation de crédits par jour (fuseau de Paris). */

export const DASHBOARD_TIME_ZONE = "Europe/Paris";

export type DailyPoint = { day: string; credits: number };

const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: DASHBOARD_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function toDayKey(date: Date): string {
  return dayKey.format(date);
}

/**
 * Renvoie exactement `days` points consécutifs se terminant aujourd'hui,
 * à zéro pour les jours sans consommation.
 */
export function dailyConsumption(
  rows: { credits: number; created_at: string }[],
  now: Date = new Date(),
  days = 30,
): DailyPoint[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = toDayKey(new Date(row.created_at));
    totals.set(key, (totals.get(key) ?? 0) + row.credits);
  }
  const points: DailyPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    // Midi UTC évite tout saut de jour lié aux changements d'heure.
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i, 12));
    const key = toDayKey(d);
    points.push({ day: key, credits: totals.get(key) ?? 0 });
  }
  return points;
}

/** Graduation d'axe « propre » (1, 2, 5 × 10ⁿ) couvrant au moins `max`. */
export function niceMax(max: number): number {
  if (max <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * pow >= max) return step * pow;
  }
  return 10 * pow;
}
