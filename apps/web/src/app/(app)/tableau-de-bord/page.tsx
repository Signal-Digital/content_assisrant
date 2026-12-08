import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/layout/page-header";
import { QueryToast } from "@/components/layout/query-toast";
import { navigation } from "@/config/navigation";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { brandCompletion, getBrandProfile } from "@/features/brand/queries";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function DashboardPage() {
  const user = await requireUser();
  const profile = await getBrandProfile(user.organization.id);
  if (profile && !profile.onboarding_completed_at && canEditOrganization(user)) redirect("/bienvenue");

  const completion = brandCompletion(profile);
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

      {completion < 100 && (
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
                      <Badge variant="outline">Phase {item.phase}</Badge>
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
