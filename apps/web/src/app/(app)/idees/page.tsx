import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { getGeneratorContext, getIdeas, type IdeaFilter } from "@/features/generator/queries";
import { IdeasForm } from "@/features/generator/components/generator-forms";
import { IdeaCard } from "@/features/generator/components/idea-card";

export const metadata: Metadata = { title: "Idées de contenus" };

const filters: { value: IdeaFilter; label: string }[] = [
  { value: "actives", label: "Toutes" },
  { value: "favorites", label: "Favoris" },
  { value: "archivees", label: "Archivées" },
];

export default async function IdeasPage({ searchParams }: { searchParams: Promise<{ filtre?: string }> }) {
  const user = await requireUser();
  const { filtre } = await searchParams;
  const filter: IdeaFilter = filters.some((f) => f.value === filtre) ? (filtre as IdeaFilter) : "actives";
  const [ctx, ideas] = await Promise.all([getGeneratorContext(user.organization.id), getIdeas(user.organization.id, filter)]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Idées de contenus"
        description={`Des sujets de publications pensés pour ${user.organization.name}, réseau par réseau.`}
      />

      <Card>
        <CardHeader>
          <CardTitle>Trouver de nouvelles idées</CardTitle>
          <CardDescription>
            L&apos;IA s&apos;appuie sur le profil de votre entreprise. Précisez un thème si vous avez une actualité.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <IdeasForm initialKey={randomUUID()} cost={ctx.ideasCost} balance={ctx.balance} profileReady={ctx.profileReady} />
        </CardContent>
      </Card>

      <section aria-labelledby="mes-idees" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="mes-idees" className="text-lg font-semibold">
            Mes idées
          </h2>
          <nav aria-label="Filtrer les idées" className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
            {filters.map((f) => (
              <Link
                key={f.value}
                href={f.value === "actives" ? "/idees" : `/idees?filtre=${f.value}`}
                aria-current={filter === f.value ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1",
                  filter === f.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        </div>
        {ideas.length > 0 ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="liste-idees">
            {ideas.map((idea) => (
              <li key={idea.id}>
                <IdeaCard idea={idea} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
            <Lightbulb className="size-8 text-turquoise-strong" aria-hidden />
            <p className="font-medium">
              {filter === "actives" ? "Aucune idée pour l'instant" : filter === "favorites" ? "Aucune idée en favori" : "Aucune idée archivée"}
            </p>
            {filter === "actives" && (
              <p className="max-w-md text-sm text-muted-foreground">Lancez une première génération ci-dessus : 5 idées arrivent en quelques secondes.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
