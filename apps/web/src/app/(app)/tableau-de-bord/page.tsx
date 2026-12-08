import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { navigation } from "@/config/navigation";

export const metadata: Metadata = { title: "Tableau de bord" };

export default function DashboardPage() {
  const modules = navigation[0]!.items.filter((i) => i.href !== "/tableau-de-bord");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Bonjour 👋"
        description="Que voulez-vous créer aujourd'hui ? Les indicateurs (crédits, dernières créations, idées recommandées) arriveront à la phase 4."
      />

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
