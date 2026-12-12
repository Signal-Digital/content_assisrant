import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { ChevronLeft, ChevronRight, PenLine, Sparkles } from "lucide-react";
import {
  socialPlatformLabels,
  type SocialPlatform,
} from "@content-assistant/shared";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  dayKeyOf,
  monthLabel,
  monthParam,
  parseMonth,
  planCount,
  plannableDays,
  shiftMonth,
} from "@/features/calendar/dates";
import { getGeneratorContext } from "@/features/generator/queries";
import { PlanMonthForm } from "@/features/calendar/components/plan-month";
import { getCalendarMonth, getWeekProgress } from "@/features/calendar/queries";
import { MonthView } from "@/features/calendar/components/month-view";
import { WeekProgress } from "@/features/calendar/components/week-progress";
import {
  GoalForm,
  ScheduleForm,
} from "@/features/calendar/components/calendar-forms";

export const metadata: Metadata = { title: "Calendrier" };
/** La planification du mois par l'IA peut prendre jusqu'à une minute. */
export const maxDuration = 120;

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ mois?: string }>;
}) {
  const user = await requireUser();
  const { mois } = await searchParams;
  const today = dayKeyOf(new Date());
  const month = parseMonth(mois, today);
  const [data, week, ctx] = await Promise.all([
    getCalendarMonth(user.organization.id, month),
    getWeekProgress(user.organization.id),
    getGeneratorContext(user.organization.id),
  ]);
  const plannable = plannableDays(month, today);
  const current = parseMonth(undefined, today);
  const isCurrent =
    month.year === current.year && month.month === current.month;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendrier"
        description="Organisez vos publications dans le mois, suivez votre rythme et cochez ce qui est publié."
        actions={
          <Button asChild>
            <Link href="/redaction">
              <PenLine aria-hidden /> Rédiger une publication
            </Link>
          </Button>
        }
      />

      <WeekProgress data={week}>
        {canEditOrganization(user) && <GoalForm goal={week.goal} />}
      </WeekProgress>

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <section aria-labelledby="mois-titre" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="mois-titre"
              className="text-lg font-semibold"
              data-testid="mois-affiche"
            >
              {monthLabel(month)}
            </h2>
            <nav
              className="flex items-center gap-1"
              aria-label="Changer de mois"
            >
              <Button asChild variant="outline" size="icon" className="size-8">
                <Link
                  href={`/calendrier?mois=${monthParam(shiftMonth(month, -1))}`}
                  aria-label="Mois précédent"
                >
                  <ChevronLeft aria-hidden />
                </Link>
              </Button>
              {!isCurrent && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/calendrier">Aujourd&apos;hui</Link>
                </Button>
              )}
              <Button asChild variant="outline" size="icon" className="size-8">
                <Link
                  href={`/calendrier?mois=${monthParam(shiftMonth(month, 1))}`}
                  aria-label="Mois suivant"
                >
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            </nav>
          </div>
          <MonthView
            month={month}
            grid={data.grid}
            byDay={data.byDay}
            ideasByDay={data.ideasByDay}
            today={today}
          />
        </section>

        <div className="order-first space-y-6 xl:order-none">
          {plannable.length > 0 && (
            <Card className="border-turquoise/50" data-testid="plan-mois">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles
                    className="size-4 text-turquoise-strong"
                    aria-hidden
                  />{" "}
                  Brio, planifie mon mois
                </CardTitle>
                <CardDescription>
                  Des idées datées, prêtes à rédiger, placées directement dans
                  votre calendrier.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PlanMonthForm
                  key={monthParam(month)}
                  initialKey={randomUUID()}
                  month={monthParam(month)}
                  monthName={monthLabel(month).toLowerCase()}
                  count={planCount(plannable.length, week.goal)}
                  goal={week.goal}
                  cost={ctx.planCost}
                  balance={ctx.balance}
                  profileReady={ctx.profileReady}
                />
              </CardContent>
            </Card>
          )}
          <Card className="h-fit" data-testid="a-planifier">
            <CardHeader>
              <CardTitle className="text-base">À planifier</CardTitle>
              <CardDescription>
                Vos publications rédigées qui n&apos;ont pas encore de date.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.unplanned.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Tout est planifié. Pour ajouter une publication à un jour
                  précis, cliquez sur le « + » de ce jour.
                </p>
              ) : (
                <ul className="space-y-4">
                  {data.unplanned.map((p) => (
                    <li
                      key={p.id}
                      className="space-y-1.5 border-b pb-3 last:border-0 last:pb-0"
                    >
                      <Link
                        href={`/redaction/${p.id}`}
                        className="line-clamp-2 text-sm font-medium hover:underline"
                      >
                        {p.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {socialPlatformLabels[p.platform as SocialPlatform] ??
                          p.platform}{" "}
                        · {p.status === "final" ? "Prête" : "Brouillon"}
                      </p>
                      <ScheduleForm postId={p.id} date={null} compact />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
