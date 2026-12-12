import Link from "next/link";
import { Archive, ArchiveRestore, PenLine, Star } from "lucide-react";
import {
  contentFormatLabels,
  marketingGoalLabels,
  socialPlatformLabels,
  type ContentFormat,
  type MarketingGoal,
  type SocialPlatform,
} from "@content-assistant/shared";
import { Badge } from "@/components/ui/badge";
import { quoteFr } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { updateIdeaAction } from "../actions";
import { dayLabel } from "@/features/calendar/dates";
import type { Idea } from "../queries";

function IdeaButton({ id, op, label, children }: { id: string; op: string; label: string; children: React.ReactNode }) {
  return (
    <form action={updateIdeaAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={op} />
      <Button type="submit" variant="ghost" size="sm" aria-label={label} title={label}>
        {children}
      </Button>
    </form>
  );
}

export function IdeaCard({ idea }: { idea: Idea }) {
  const archived = idea.status === "archived";
  return (
    <Card data-testid="idee" className="flex h-full flex-col">
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {idea.platform && <Badge>{socialPlatformLabels[idea.platform as SocialPlatform]}</Badge>}
          {idea.format && <Badge variant="outline">{contentFormatLabels[idea.format as ContentFormat]}</Badge>}
          {idea.objective && idea.objective in marketingGoalLabels && (
            <Badge variant="secondary">{marketingGoalLabels[idea.objective as MarketingGoal]}</Badge>
          )}
          {idea.status === "used" && <Badge variant="outline">Déjà rédigée</Badge>}
          {idea.planned_for && idea.status !== "used" && (
            <Badge variant="outline" className="border-turquoise text-turquoise-strong">
              📅 Prévue le {dayLabel(idea.planned_for).toLowerCase()}
            </Badge>
          )}
        </div>
        <CardTitle className="text-base leading-snug">{idea.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-3 text-sm">
        {idea.hook && (
          <blockquote className="border-l-2 border-turquoise pl-3 italic text-foreground/90">{quoteFr(idea.hook)}</blockquote>
        )}
        {idea.description && <p className="text-muted-foreground">{idea.description}</p>}
        {idea.creation_tip && (
          <details className="rounded-lg bg-muted/50 p-2">
            <summary className="cursor-pointer font-medium">Conseil de réalisation</summary>
            <p className="mt-1 text-muted-foreground">{idea.creation_tip}</p>
          </details>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild size="sm">
          <Link href={`/redaction?idee=${idea.id}${idea.planned_for ? `&date=${idea.planned_for}` : ""}`}>
            <PenLine aria-hidden /> Rédiger cette idée
          </Link>
        </Button>
        <div className="flex">
          {idea.is_favorite ? (
            <IdeaButton id={idea.id} op="unfavorite" label="Retirer des favoris">
              <Star className="fill-amber-400 text-amber-500" aria-hidden />
            </IdeaButton>
          ) : (
            <IdeaButton id={idea.id} op="favorite" label="Ajouter aux favoris">
              <Star aria-hidden />
            </IdeaButton>
          )}
          {archived ? (
            <IdeaButton id={idea.id} op="restore" label="Restaurer l'idée">
              <ArchiveRestore aria-hidden />
            </IdeaButton>
          ) : (
            <IdeaButton id={idea.id} op="archive" label="Archiver l'idée">
              <Archive aria-hidden />
            </IdeaButton>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
