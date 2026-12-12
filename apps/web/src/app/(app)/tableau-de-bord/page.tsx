import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, CreditCard, FileCheck2, Lightbulb, PenLine, Coins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/layout/page-header";
import { QueryToast } from "@/components/layout/query-toast";
import { isAvailable, navigation } from "@/config/navigation";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { brandCompletion, getBrandProfile } from "@/features/brand/queries";
import { getDashboardData } from "@/features/dashboard/queries";
import { ConsumptionChart } from "@/features/dashboard/components/consumption-chart";
import { getWeekProgress } from "@/features/calendar/queries";
import { WeekProgress } from "@/features/calendar/components/week-progress";
import {
  EmptyState,
  FirstSteps,
  IdeasList,
  RecentPostsList,
  SectionCard,
  StatTile,
  SubscriptionValue,
  creditsHint,
  subscriptionHint,
} from "@/features/dashboard/components/dashboard-blocks";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function DashboardPage() {
  const user = await requireUser();
  const profile = await getBrandProfile(user.organization.id);
  if (profile && !profile.onboarding_completed_at && canEditOrganization(user)) redirect("/bienvenue");

  const completion = brandCompletion(profile);
  const [data, week] = await Promise.all([getDashboardData(user.organization.id), getWeekProgress(user.organization.id)]);
  // Le guide reste affiché tant qu'aucune publication n'a été rédigée.
  const isNew = data.counts.finalPosts === 0 && data.counts.drafts === 0;
  const firstName = user.fullName?.split(" ")[0];
  const modules = navigation[0]!.items.filter((i) => i.href !== "/tableau-de-bord");

  return (
    <div className="space-y-8">
      <Suspense>
        <QueryToast />
      </Suspense>
      <PageHeader
        title={`Bonjour${firstName ? ` ${firstName}` : ""} 👋`}
        description={`Que voulez-vous créer aujourd'hui pour ${user.organization.name} ?`}
      />

      <section aria-label="Chiffres clés" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          testId="stat-credits"
          label="Crédits disponibles"
          value={data.wallet.balance.toLocaleString("fr-FR")}
          hint={creditsHint(data)}
          icon={Coins}
          href="/abonnement"
        />
        <StatTile
          testId="stat-abonnement"
          label="Abonnement"
          value={<SubscriptionValue data={data} />}
          hint={subscriptionHint(data)}
          icon={CreditCard}
          href="/abonnement"
        />
        <StatTile
          testId="stat-idees"
          label="Idées en réserve"
          value={data.counts.ideas.toLocaleString("fr-FR")}
          hint={data.counts.ideas > 0 ? "Prêtes à être rédigées" : "Aucune idée pour l'instant"}
          icon={Lightbulb}
          href="/idees"
        />
        <StatTile
          testId="stat-publications"
          label="Publications finalisées"
          value={data.counts.finalPosts.toLocaleString("fr-FR")}
          hint={`${data.counts.drafts.toLocaleString("fr-FR")} brouillon${data.counts.drafts > 1 ? "s" : ""} en cours`}
          icon={FileCheck2}
          href="/bibliotheque"
        />
      </section>

      {!isNew && <WeekProgress data={week} link />}

      {isNew && <FirstSteps profileDone={completion === 100} hasIdeas={data.counts.ideas > 0} hasPosts={data.counts.finalPosts + data.counts.drafts > 0} />}

      {!isNew && completion < 100 && (
        <Card className="border-turquoise/40">
          <CardHeader className="flex flex-row items-start gap-4 space-y-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-turquoise-soft text-turquoise-strong">
              <Building2 className="size-5" aria-hidden />
            </span>
            <div className="flex-1 space-y-1">
              <CardTitle>Votre profil est complété à {completion} %</CardTitle>
              <CardDescription>Plus votre profil est précis, plus les contenus proposés vous ressembleront.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Progress value={completion} className="flex-1" aria-label={`Profil complété à ${completion} %`} />
            <Button asChild variant="outline">
              <Link href="/entreprise">Compléter mon profil</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard
          id="consommation"
          className="lg:col-span-2"
          title="Consommation de crédits"
          description={`30 derniers jours · ${data.consumedTotal.toLocaleString("fr-FR")} crédit${data.consumedTotal > 1 ? "s" : ""} utilisé${data.consumedTotal > 1 ? "s" : ""}`}
        >
          <ConsumptionChart points={data.consumption} />
        </SectionCard>

        <SectionCard
          id="idees-recommandees"
          title="Idées recommandées"
          link={data.ideas.length > 0 ? { label: "Toutes les idées", href: "/idees" } : undefined}
        >
          {data.ideas.length > 0 ? (
            <IdeasList ideas={data.ideas} />
          ) : (
            <EmptyState
              icon={Lightbulb}
              title="Pas encore d'idée"
              text={`Le générateur proposera des sujets adaptés à ${user.organization.name}, pour chaque réseau.`}
              action={{ label: "Trouver des idées", href: "/idees" }}
            />
          )}
        </SectionCard>
      </div>

      <SectionCard
        id="dernieres-creations"
        title="Dernières créations"
        link={data.recentPosts.length > 0 ? { label: "Bibliothèque", href: "/bibliotheque" } : undefined}
      >
        {data.recentPosts.length > 0 ? (
          <RecentPostsList posts={data.recentPosts} />
        ) : (
          <EmptyState
            icon={PenLine}
            title="Aucune publication pour l'instant"
            text="Vos textes rédigés, brouillons et publications finalisées apparaîtront ici."
            action={{ label: "Rédiger une publication", href: "/redaction" }}
          />
        )}
      </SectionCard>

      <section aria-labelledby="modules-title" className="space-y-4">
        <h2 id="modules-title" className="text-lg font-semibold">
          Vos outils
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="group block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                <Card className="h-full transition-shadow group-hover:shadow-md">
                  <CardHeader>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex size-10 items-center justify-center rounded-xl bg-turquoise-soft text-turquoise-strong">
                        <item.icon className="size-5" aria-hidden />
                      </span>
                      {isAvailable(item) ? <Badge variant="secondary">Disponible</Badge> : <Badge variant="outline">Bientôt</Badge>}
                    </div>
                    <CardTitle className="flex items-center gap-1">
                      {item.title}
                      <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                    </CardTitle>
                    <CardDescription>{item.description}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
