/**
 * Temps forts du calendrier français, proposés à l'IA pour le plan du mois.
 * Liste fixe et vérifiable : l'IA ne doit pas inventer d'événements.
 */
type Occasion = { key: string; label: string };

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher, calendrier grégorien). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return keyOf(year, month, day);
}

const shift = (key: string, days: number) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const weekday = (key: string) => new Date(`${key}T12:00:00Z`).getUTCDay(); // 0 = dimanche

/** n-ième jour de semaine du mois (n = -1 : le dernier). */
function nthWeekday(year: number, month: number, dow: number, n: number): string {
  if (n > 0) {
    let k = keyOf(year, month, 1);
    while (weekday(k) !== dow) k = shift(k, 1);
    return shift(k, 7 * (n - 1));
  }
  const next = month === 12 ? keyOf(year + 1, 1, 1) : keyOf(year, month + 1, 1);
  let k = shift(next, -1);
  while (weekday(k) !== dow) k = shift(k, -1);
  return k;
}

export function occasionsOfYear(year: number): Occasion[] {
  const easter = easterSunday(year);
  const pentecost = shift(easter, 49);
  // Fête des mères : dernier dimanche de mai, ou premier dimanche de juin si c'est la Pentecôte.
  let mothers = nthWeekday(year, 5, 0, -1);
  if (mothers === pentecost) mothers = shift(mothers, 7);
  const list: Occasion[] = [
    { key: keyOf(year, 1, 1), label: "Jour de l'An" },
    { key: nthWeekday(year, 1, 0, 1), label: "Épiphanie (galette des rois, premier dimanche de janvier)" },
    { key: nthWeekday(year, 1, 3, 2), label: "Début habituel des soldes d'hiver (deuxième mercredi de janvier)" },
    { key: keyOf(year, 2, 2), label: "Chandeleur (crêpes)" },
    { key: keyOf(year, 2, 14), label: "Saint-Valentin" },
    { key: nthWeekday(year, 3, 0, 1), label: "Fête des grands-mères" },
    { key: keyOf(year, 3, 8), label: "Journée internationale des droits des femmes" },
    { key: keyOf(year, 3, 20), label: "Arrivée du printemps" },
    { key: keyOf(year, 4, 1), label: "Poisson d'avril" },
    { key: easter, label: "Pâques" },
    { key: shift(easter, 1), label: "Lundi de Pâques (jour férié)" },
    { key: keyOf(year, 5, 1), label: "Fête du Travail (jour férié)" },
    { key: keyOf(year, 5, 8), label: "Victoire du 8 mai 1945 (jour férié)" },
    { key: shift(easter, 39), label: "Ascension (jour férié, souvent un pont)" },
    { key: pentecost, label: "Pentecôte" },
    { key: shift(easter, 50), label: "Lundi de Pentecôte" },
    { key: mothers, label: "Fête des mères" },
    { key: nthWeekday(year, 6, 0, 3), label: "Fête des pères" },
    { key: keyOf(year, 6, 21), label: "Fête de la musique et début de l'été" },
    { key: nthWeekday(year, 6, 3, -1), label: "Début habituel des soldes d'été (dernier mercredi de juin)" },
    { key: keyOf(year, 7, 14), label: "Fête nationale (jour férié)" },
    { key: keyOf(year, 8, 15), label: "Assomption (jour férié)" },
    { key: keyOf(year, 9, 1), label: "Rentrée (début septembre)" },
    { key: keyOf(year, 10, 31), label: "Halloween" },
    { key: keyOf(year, 11, 1), label: "Toussaint (jour férié)" },
    { key: keyOf(year, 11, 11), label: "Armistice de 1918 (jour férié)" },
    { key: shift(nthWeekday(year, 11, 4, 4), 1), label: "Black Friday" },
    { key: nthWeekday(year, 12, 0, 1), label: "Début de la période des fêtes (premier dimanche de décembre)" },
    { key: keyOf(year, 12, 24), label: "Réveillon de Noël" },
    { key: keyOf(year, 12, 25), label: "Noël (jour férié)" },
    { key: keyOf(year, 12, 31), label: "Réveillon du Nouvel An" },
  ];
  return list.sort((a, b) => a.key.localeCompare(b.key));
}

/** Temps forts entre deux jours inclus, avec une semaine d'avance (pour préparer la publication). */
export function occasionsBetween(start: string, end: string): Occasion[] {
  const until = shift(end, 7);
  const years = new Set([Number(start.slice(0, 4)), Number(until.slice(0, 4))]);
  return [...years].flatMap(occasionsOfYear).filter((o) => o.key >= start && o.key <= until);
}
