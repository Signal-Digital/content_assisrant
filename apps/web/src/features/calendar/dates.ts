/**
 * Dates du calendrier éditorial, toujours à l'heure de Paris.
 * Une date de calendrier est une clé « AAAA-MM-JJ ». En base, une date prévue est enregistrée
 * à midi UTC (13 h ou 14 h à Paris) : elle reste le même jour quel que soit le fuseau ou l'heure d'été.
 */
export const TIME_ZONE = "Europe/Paris";

const keyFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** Jour (heure de Paris) d'un instant. */
export function dayKeyOf(date: Date | string): string {
  return keyFormatter.format(typeof date === "string" ? new Date(date) : date);
}

export const isDayKey = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s);

/** Valeur enregistrée en base pour une date prévue. */
export const scheduledValue = (key: string) => `${key}T12:00:00.000Z`;

const utcNoon = (key: string) => new Date(`${key}T12:00:00Z`);
const keyOfUtc = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(key: string, days: number): string {
  const d = utcNoon(key);
  d.setUTCDate(d.getUTCDate() + days);
  return keyOfUtc(d);
}

/** Lundi = 0 … dimanche = 6. */
export const weekdayIndex = (key: string) => (utcNoon(key).getUTCDay() + 6) % 7;

/** Lundi et dimanche de la semaine d'un jour. */
export function weekOf(key: string): { start: string; end: string } {
  const start = addDays(key, -weekdayIndex(key));
  return { start, end: addDays(start, 6) };
}

export type Month = { year: number; month: number }; // month : 1 à 12

/** « 2026-12 » ; mois courant (Paris) si absent ou invalide. */
export function parseMonth(param: string | undefined, today: string): Month {
  const m = param && /^(\d{4})-(0[1-9]|1[0-2])$/.exec(param);
  if (m) {
    const year = Number(m[1]);
    if (year >= 2000 && year <= 2100) return { year, month: Number(m[2]) };
  }
  return { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
}

export const monthParam = (m: Month) => `${m.year}-${String(m.month).padStart(2, "0")}`;

export function shiftMonth(m: Month, delta: number): Month {
  const i = m.year * 12 + (m.month - 1) + delta;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

/** Semaines (lundi → dimanche) qui couvrent le mois, avec les jours des mois voisins. */
export function monthGrid(m: Month): string[][] {
  const first = `${monthParam(m)}-01`;
  const next = shiftMonth(m, 1);
  const last = addDays(`${monthParam(next)}-01`, -1);
  let day = weekOf(first).start;
  const end = weekOf(last).end;
  const weeks: string[][] = [];
  while (day <= end) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(day);
      day = addDays(day, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

export function monthLabel(m: Month): string {
  const label = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(m.year, m.month - 1, 15)),
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function dayLabel(key: string, style: "long" | "short" = "long"): string {
  const opts: Intl.DateTimeFormatOptions =
    style === "long" ? { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" } : { weekday: "short", day: "numeric", timeZone: "UTC" };
  const label = new Intl.DateTimeFormat("fr-FR", opts).format(utcNoon(key));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Jour affiché d'une publication dans le calendrier : date prévue, sinon date de publication. */
export function calendarDayOf(p: { scheduled_for: string | null; published_at: string | null }): string | null {
  const ref = p.scheduled_for ?? p.published_at;
  return ref ? dayKeyOf(ref) : null;
}

/** Jours encore planifiables d'un mois : à partir de demain pour le mois en cours. */
export function plannableDays(m: Month, today: string): string[] {
  const prefix = monthParam(m);
  return monthGrid(m)
    .flat()
    .filter((d) => d.startsWith(prefix) && d > today);
}

/** Nombre de publications à prévoir : objectif hebdomadaire (3 par défaut) au prorata des jours restants. */
export function planCount(days: number, goal: number | null): number {
  if (days <= 0) return 0;
  return Math.max(2, Math.min(20, Math.round(((goal ?? 3) * days) / 7)));
}
