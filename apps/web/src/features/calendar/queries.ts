import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, calendarDayOf, dayKeyOf, monthGrid, weekOf, type Month } from "./dates";

export type PlannedIdea = { id: string; title: string; platform: string | null; planned_for: string };

export type CalendarPost = {
  id: string;
  title: string;
  platform: string;
  format: string | null;
  status: string;
  scheduled_for: string | null;
  published_at: string | null;
};

const FIELDS = "id, title, platform, format, status, scheduled_for, published_at";
/** Marge d'un jour autour des bornes : les dates sont rangées ensuite au jour de Paris. */
const from = (key: string) => `${addDays(key, -1)}T00:00:00Z`;
const to = (key: string) => `${addDays(key, 2)}T00:00:00Z`;

/** Publications du mois affiché (avec les jours voisins de la grille), rangées par jour. */
export async function getCalendarMonth(organizationId: string, month: Month) {
  const grid = monthGrid(month);
  const first = grid[0]![0]!;
  const last = grid.at(-1)![6]!;
  const supabase = await createClient();
  const [planned, published, unplanned, ideas] = await Promise.all([
    supabase
      .from("posts")
      .select(FIELDS)
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .gte("scheduled_for", from(first))
      .lt("scheduled_for", to(last))
      .order("scheduled_for"),
    supabase
      .from("posts")
      .select(FIELDS)
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .is("scheduled_for", null)
      .gte("published_at", from(first))
      .lt("published_at", to(last)),
    supabase
      .from("posts")
      .select(FIELDS)
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .is("scheduled_for", null)
      .is("published_at", null)
      .order("updated_at", { ascending: false })
      .limit(20),
    supabase
      .from("content_ideas")
      .select("id, title, platform, planned_for")
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .in("status", ["new", "saved"])
      .gte("planned_for", first)
      .lte("planned_for", last)
      .order("created_at"),
  ]);
  for (const r of [planned, published, unplanned, ideas]) if (r.error) throw r.error;

  const ideasByDay = new Map<string, PlannedIdea[]>();
  for (const i of ideas.data ?? []) {
    if (!i.planned_for) continue;
    const idea = { ...i, planned_for: i.planned_for };
    ideasByDay.set(i.planned_for, [...(ideasByDay.get(i.planned_for) ?? []), idea]);
  }

  const byDay = new Map<string, CalendarPost[]>();
  for (const p of [...(planned.data ?? []), ...(published.data ?? [])]) {
    const day = calendarDayOf(p);
    if (!day || day < first || day > last) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), p]);
  }
  return { grid, byDay, ideasByDay, unplanned: unplanned.data ?? [] };
}

/** Avancement de la semaine en cours (heure de Paris) par rapport à l'objectif de l'entreprise. */
export async function getWeekProgress(organizationId: string, now = new Date()) {
  const today = dayKeyOf(now);
  const week = weekOf(today);
  const supabase = await createClient();
  const [posts, brand, ideas] = await Promise.all([
    supabase
      .from("posts")
      .select("id, scheduled_for, published_at")
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .or(
        `and(scheduled_for.gte.${from(week.start)},scheduled_for.lt.${to(week.end)}),and(published_at.gte.${from(week.start)},published_at.lt.${to(week.end)})`,
      ),
    supabase.from("brand_profiles").select("posts_per_week").eq("organization_id", organizationId).maybeSingle(),
    supabase
      .from("content_ideas")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .in("status", ["new", "saved"])
      .gte("planned_for", week.start)
      .lte("planned_for", week.end),
  ]);
  if (posts.error) throw posts.error;
  const inWeek = (posts.data ?? []).filter((p) => {
    const day = calendarDayOf(p);
    return !!day && day >= week.start && day <= week.end;
  });
  return {
    today,
    week,
    goal: brand.data?.posts_per_week ?? null,
    /** Publications datées cette semaine, y compris les idées du plan pas encore rédigées. */
    planned: inWeek.length + (ideas.count ?? 0),
    published: inWeek.filter((p) => p.published_at).length,
  };
}
