import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getGeneratorContext, getIdea } from "@/features/generator/queries";
import { PostForm } from "@/features/generator/components/generator-forms";
import { dayLabel, isDayKey } from "@/features/calendar/dates";

export const metadata: Metadata = { title: "Rédaction" };

export default async function WritingPage({ searchParams }: { searchParams: Promise<{ idee?: string; date?: string }> }) {
  const user = await requireUser();
  const { idee, date } = await searchParams;
  const scheduledDate = isDayKey(date) ? { key: date, label: dayLabel(date) } : null;
  const ideaId = idee && /^[0-9a-f-]{36}$/i.test(idee) ? idee : null;
  const [ctx, idea] = await Promise.all([
    getGeneratorContext(user.organization.id),
    ideaId ? getIdea(user.organization.id, ideaId) : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Rédaction"
        description="Un texte prêt à publier : trois accroches au choix, le texte, l'appel à l'action et les hashtags."
      />
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>{idea ? `Rédiger : ${idea.title}` : "Nouvelle publication"}</CardTitle>
          <CardDescription>
            Vous pourrez tout modifier ensuite. La publication est enregistrée en brouillon dans votre bibliothèque.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PostForm
            initialKey={randomUUID()}
            idea={idea}
            defaultPlatform={ctx.networks[0] ?? "instagram"}
            cost={ctx.postCost}
            imageCost={ctx.imageCost}
            scheduledDate={scheduledDate}
            balance={ctx.balance}
            profileReady={ctx.profileReady}
          />
        </CardContent>
      </Card>
    </div>
  );
}
