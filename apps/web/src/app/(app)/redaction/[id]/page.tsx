import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Trash2 } from "lucide-react";
import {
  contentFormatLabels,
  postStatusLabels,
  socialPlatformLabels,
  type ContentFormat,
  type PostStatus,
  type SocialPlatform,
} from "@content-assistant/shared";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/forms/form-message";
import { getImageCostContext, getPost, getPostImage } from "@/features/generator/queries";
import { trashPostAction } from "@/features/generator/actions";
import { PostEditor } from "@/features/generator/components/post-editor";
import { PostImage } from "@/features/generator/components/post-image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PublishedToggle, ScheduleForm } from "@/features/calendar/components/calendar-forms";
import { dayKeyOf, dayLabel } from "@/features/calendar/dates";

export const metadata: Metadata = { title: "Publication" };

export default async function PostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nouveau?: string; image?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const { nouveau, image: imageRequested } = await searchParams;
  const post = await getPost(user.organization.id, id);
  if (!post) notFound();
  const [image, imageCost] = await Promise.all([
    getPostImage(user.organization.id, post.image_asset_id),
    getImageCostContext(user.organization.id),
  ]);
  // Clé stable pour la création automatique : l'identifiant de la génération du texte (unique).
  const autoKey = imageRequested === "1" && post.generation_id ? `image:${post.generation_id}` : null;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/bibliotheque">
          <ArrowLeft aria-hidden /> Bibliothèque
        </Link>
      </Button>
      <PageHeader
        title={post.title}
        actions={
          <form action={trashPostAction}>
            <input type="hidden" name="id" value={post.id} />
            <Button type="submit" variant="ghost" size="sm" className="text-destructive">
              <Trash2 aria-hidden /> Supprimer
            </Button>
          </form>
        }
      />
      <div className="flex flex-wrap gap-1.5">
        <Badge variant={post.status === "final" ? "default" : "secondary"} data-testid="statut-publication">
          {postStatusLabels[post.status as PostStatus]}
        </Badge>
        {post.format && <Badge variant="outline">{contentFormatLabels[post.format as ContentFormat]}</Badge>}
        {post.published_at && <Badge className="bg-turquoise-soft text-turquoise-strong">Publiée</Badge>}
      </div>
      {nouveau && (
        <FormMessage
          success={
            autoKey
              ? "Votre publication est rédigée et enregistrée en brouillon. Son image est en cours de création, plus bas sur la page."
              : "Votre publication est rédigée et enregistrée en brouillon. Relisez-la, choisissez l'accroche, puis copiez le texte."
          }
        />
      )}
      <PostEditor
        post={{
          id: post.id,
          title: post.title,
          platform: post.platform as SocialPlatform,
          hook: post.hook,
          hook_options: post.hook_options,
          body: post.body,
          cta: post.cta,
          hashtags: post.hashtags,
          status: post.status,
        }}
      />
      <Card data-testid="planification">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarDays className="size-4 text-turquoise-strong" aria-hidden /> Planification
          </CardTitle>
          <CardDescription>
            {post.published_at
              ? `Publiée le ${dayLabel(dayKeyOf(post.published_at))}.`
              : post.scheduled_for
                ? `Prévue le ${dayLabel(dayKeyOf(post.scheduled_for))}. Une fois postée sur ${socialPlatformLabels[post.platform as SocialPlatform]}, cochez « Je l'ai publiée ».`
                : "Choisissez le jour où vous comptez la publier : elle apparaîtra dans votre calendrier."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <ScheduleForm postId={post.id} date={post.scheduled_for ? dayKeyOf(post.scheduled_for) : null} />
          <PublishedToggle postId={post.id} publishedAt={post.published_at} />
        </CardContent>
      </Card>
      <PostImage
        postId={post.id}
        image={image}
        autoKey={autoKey}
        cost={imageCost.cost}
        balance={imageCost.balance}
      />
    </div>
  );
}
