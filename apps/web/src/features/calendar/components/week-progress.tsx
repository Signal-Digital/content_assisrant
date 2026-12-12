import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Progress } from "@/components/ui/progress";

export type WeekProgressData = { goal: number | null; planned: number; published: number };

/** Avancement de la semaine : publications prévues ou publiées, par rapport à l'objectif. */
export function WeekProgress({ data, link = false, children }: { data: WeekProgressData; link?: boolean; children?: React.ReactNode }) {
  const { goal, planned, published } = data;
  const pct = goal ? Math.min(100, Math.round((planned / goal) * 100)) : 0;
  const message = !goal
    ? "Fixez-vous un objectif de rythme : la régularité compte plus que la quantité."
    : planned >= goal
      ? "Objectif de la semaine atteint, bravo !"
      : `Encore ${goal - planned} publication${goal - planned > 1 ? "s" : ""} à prévoir cette semaine.`;
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4" data-testid="semaine">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-2 font-medium">
          <CalendarDays className="mt-1 size-4 shrink-0 text-turquoise-strong" aria-hidden />
          <span>
            Cette semaine :{" "}
            <strong data-testid="semaine-compte">
              {planned}
              {goal ? ` sur ${goal}` : ""}
            </strong>{" "}
            {planned > 1 || (goal ?? 0) > 1 ? "publications prévues" : "publication prévue"}
            {published > 0 && (
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                · {published} déjà publiée{published > 1 ? "s" : ""}
              </span>
            )}
          </span>
        </p>
        {link && (
          <Link href="/calendrier" className="text-sm font-medium text-turquoise-strong underline-offset-4 hover:underline">
            Ouvrir le calendrier
          </Link>
        )}
      </div>
      {goal ? <Progress value={pct} aria-label={`Objectif de la semaine atteint à ${pct} %`} /> : null}
      <p className="text-sm text-muted-foreground">{message}</p>
      {children}
    </div>
  );
}
