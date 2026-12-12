import Link from "next/link";
import { Check, Lightbulb, Plus } from "lucide-react";
import { socialPlatformLabels, type SocialPlatform } from "@content-assistant/shared";
import { cn } from "@/lib/utils";
import { dayLabel, type Month } from "../dates";
import type { CalendarPost, PlannedIdea } from "../queries";

const PLATFORM_DOT: Record<string, string> = {
  instagram: "bg-pink-500",
  tiktok: "bg-neutral-900",
  linkedin: "bg-sky-600",
};

const WEEKDAYS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

function statusOf(p: CalendarPost) {
  if (p.published_at) return { label: "Publiée", cls: "border-turquoise bg-turquoise-soft" };
  if (p.status === "final") return { label: "Prête", cls: "border-border bg-card" };
  return { label: "Brouillon", cls: "border-dashed border-muted-foreground/40 bg-muted/40" };
}

function PostChip({ post }: { post: CalendarPost }) {
  const s = statusOf(post);
  const platform = socialPlatformLabels[post.platform as SocialPlatform] ?? post.platform;
  return (
    <Link
      href={`/redaction/${post.id}`}
      className={cn("block rounded-md border px-1.5 py-1 text-xs leading-tight hover:shadow-sm focus-visible:outline-2 focus-visible:outline-ring", s.cls)}
      title={`${post.title} · ${platform} · ${s.label}`}
      data-testid="calendrier-publication"
    >
      <span className="flex items-center gap-1">
        <span className={cn("size-2 shrink-0 rounded-full", PLATFORM_DOT[post.platform] ?? "bg-muted-foreground")} aria-hidden />
        <span className="sr-only">{platform} : </span>
        <span className="line-clamp-2 font-medium">{post.title}</span>
        {post.published_at && <Check className="ml-auto size-3 shrink-0 text-turquoise-strong" aria-label="Publiée" />}
      </span>
      <span className="sr-only"> ({s.label})</span>
    </Link>
  );
}

function IdeaChip({ idea }: { idea: PlannedIdea }) {
  const platform = idea.platform ? (socialPlatformLabels[idea.platform as SocialPlatform] ?? idea.platform) : null;
  return (
    <Link
      href={`/redaction?idee=${idea.id}&date=${idea.planned_for}`}
      className="block rounded-md border border-dashed border-turquoise/70 bg-background px-1.5 py-1 text-xs leading-tight text-muted-foreground hover:text-foreground hover:shadow-sm focus-visible:outline-2 focus-visible:outline-ring"
      title={`Idée à rédiger : ${idea.title}${platform ? ` · ${platform}` : ""}`}
      data-testid="calendrier-idee"
    >
      <span className="flex items-center gap-1">
        <Lightbulb className="size-3 shrink-0 text-turquoise-strong" aria-hidden />
        {idea.platform && <span className={cn("size-2 shrink-0 rounded-full", PLATFORM_DOT[idea.platform] ?? "bg-muted-foreground")} aria-hidden />}
        <span className="sr-only">Idée à rédiger{platform ? `, ${platform}` : ""} : </span>
        <span className="line-clamp-2">{idea.title}</span>
      </span>
    </Link>
  );
}

/** Vue du mois : grille sur ordinateur, liste des jours sur téléphone. */
export function MonthView({
  month,
  grid,
  byDay,
  ideasByDay,
  today,
}: {
  month: Month;
  grid: string[][];
  byDay: Map<string, CalendarPost[]>;
  ideasByDay: Map<string, PlannedIdea[]>;
  today: string;
}) {
  const count = (d: string) => (byDay.get(d)?.length ?? 0) + (ideasByDay.get(d)?.length ?? 0);
  const prefix = `${month.year}-${String(month.month).padStart(2, "0")}`;
  const monthDays = grid.flat().filter((d) => d.startsWith(prefix));

  return (
    <>
      {/* Ordinateur et tablette */}
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block" data-testid="grille-mois">
        <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-medium text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {grid.flat().map((day) => {
            const posts = byDay.get(day) ?? [];
            const inMonth = day.startsWith(prefix);
            const isToday = day === today;
            return (
              <div
                key={day}
                className={cn("group min-h-28 space-y-1 border-b border-r p-1.5 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-muted/30")}
                data-day={day}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs",
                      isToday ? "bg-navy font-semibold text-white" : inMonth ? "text-foreground" : "text-muted-foreground",
                    )}
                    aria-current={isToday ? "date" : undefined}
                  >
                    {Number(day.slice(8))}
                  </span>
                  {inMonth && day >= today && (
                    <Link
                      href={`/redaction?date=${day}`}
                      className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                      aria-label={`Rédiger une publication pour le ${dayLabel(day)}`}
                    >
                      <Plus className="size-4" aria-hidden />
                    </Link>
                  )}
                </div>
                {posts.map((p) => (
                  <PostChip key={p.id} post={p} />
                ))}
                {(ideasByDay.get(day) ?? []).map((i) => (
                  <IdeaChip key={i.id} idea={i} />
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Téléphone : uniquement les jours qui ont des publications, et aujourd'hui */}
      <ol className="space-y-3 md:hidden" data-testid="liste-mois">
        {monthDays
          .filter((d) => count(d) > 0 || d === today)
          .map((day) => (
            <li key={day} className="rounded-xl border bg-card p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className={cn("text-sm font-semibold", day === today && "text-turquoise-strong")}>
                  {dayLabel(day)}
                  {day === today && " · aujourd'hui"}
                </p>
                {day >= today && (
                  <Link href={`/redaction?date=${day}`} className="flex items-center gap-1 text-xs font-medium text-turquoise-strong">
                    <Plus className="size-3.5" aria-hidden /> Rédiger
                  </Link>
                )}
              </div>
              <div className="space-y-1.5">
                {(byDay.get(day) ?? []).map((p) => (
                  <PostChip key={p.id} post={p} />
                ))}
                {(ideasByDay.get(day) ?? []).map((i) => (
                  <IdeaChip key={i.id} idea={i} />
                ))}
                {count(day) === 0 && <p className="text-xs text-muted-foreground">Rien de prévu.</p>}
              </div>
            </li>
          ))}
      </ol>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Légende">
        {Object.entries(PLATFORM_DOT).map(([p, cls]) => (
          <li key={p} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", cls)} aria-hidden />
            {socialPlatformLabels[p as SocialPlatform]}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <Lightbulb className="size-3 text-turquoise-strong" aria-hidden /> Idée à rédiger
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-dashed border-muted-foreground/40 bg-muted/40" aria-hidden /> Brouillon
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border bg-card" aria-hidden /> Prête
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-turquoise bg-turquoise-soft" aria-hidden /> Publiée
        </li>
      </ul>
    </>
  );
}
