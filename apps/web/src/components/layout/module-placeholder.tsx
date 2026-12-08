import { Construction } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import type { NavItem } from "@/config/navigation";

/**
 * Écran affiché pour un module pas encore développé.
 * Volontairement explicite : aucune fausse donnée n'est présentée.
 */
export function ModulePlaceholder({ item }: { item: NavItem }) {
  return (
    <div className="space-y-6">
      <PageHeader title={item.title} description={item.description} />
      <Card className="border-dashed">
        <CardHeader className="items-start">
          <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-turquoise-soft text-turquoise-strong">
            <item.icon className="size-5" aria-hidden />
          </div>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Module en préparation
            <Badge variant="secondary" className="gap-1">
              <Construction className="size-3" aria-hidden /> Phase {item.phase}
            </Badge>
          </CardTitle>
          <CardDescription>
            Ce module sera disponible à la phase {item.phase} du développement. Aucune donnée n&apos;est encore
            enregistrée ici.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>
    </div>
  );
}
