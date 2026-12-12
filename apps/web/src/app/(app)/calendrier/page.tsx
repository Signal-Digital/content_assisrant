import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { socialPlatformLabels, type SocialPlatform } from "@content-assistant/shared";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dayKeyOf, monthLabel, monthParam, parseMonth, shiftMonth } from "@/features/calendar/dates";
import { getCalendarMonth, getWeekProgress } from "@/features/calendar/queries";
import { MonthView } from "@/features/calendar/components/month-view";
import { WeekProgress } from "@/features/calendar/components/week-progress";
import { GoalForm, ScheduleForm } from "@/features/calendar/components/calendar-forms";

export const metadata: Metadata = { title: "Calendrier" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const user = await requireUser();
  const { mois } = await searchParams;
  const today = dayKeyOf(new Date());
  const month = parseMonth(mois, today);
  const [data, week] = await Promise.all([getCalendarMonth(user.organization.id, month), getWeekProgress(user.organization.id)]);
  const current = parseMonth(undefined, today);
  const isCurrent = month.year === current.year && month.month === current.month;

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

      <WeekProgress data={week}>{canEditOrganization(user) && <GoalForm goal={week.goal} />}</WeekProgress>

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <section aria-labelledby="mois-titre" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="mois-titre" className="text-lg font-semibold" data-testid="mois-affiche">
              {monthLabel(month)}
            </h2>
            <nav className="flex items-center gap-1" aria-label="Changer de mois">
              <Button asChild variant="outline" size="icon" className="size-8">
                <Link href={`/calendrier?mois=${monthParam(shiftMonth(month, -1))}`} aria-label="Mois précédent">
                  <ChevronLeft aria-hidden />
                </Link>
              </Button>
              {!isCurrent && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/calendrier">Aujourd&apos;hui</Link>
                </Button>
              )}
              <Button asChild variant="outline" size="icon" className="size-8">
                <Link href={`/calendrier?mois=${monthParam(shiftMonth(month, 1))}`} aria-label="Mois suivant">
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            </nav>
          </div>
          <MonthView month={month} grid={data.grid} byDay={data.byDay} today={today} />
        </section>

        <Card className="h-fit" data-testid="a-planifier">
          <CardHeader>
            <CardTitle className="text-base">À planifier</CardTitle>
            <CardDescription>Vos publications rédigées qui n&apos;ont pas encore de date.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.unplanned.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tout est planifié. Pour ajouter une publication à un jour précis, cliquez sur le « + » de ce jour.
              </p>
            ) : (
              <ul className="space-y-4">
                {data.unplanned.map((p) => (
                  <li key={p.id} className="space-y-1.5 border-b pb-3 last:border-0 last:pb-0">
                    <Link href={`/redaction/${p.id}`} className="line-clamp-2 text-sm font-medium hover:underline">
                      {p.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {socialPlatformLabels[p.platform as SocialPlatform] ?? p.platform} · {p.status === "final" ? "Prête" : "Brouillon"}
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
  );
}
