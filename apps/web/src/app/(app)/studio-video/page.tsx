import type { Metadata } from "next";
import { Clapperboard } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { SubmitButton } from "@/components/forms/submit-button";
import { createVideoProjectAction } from "@/features/video/actions";
import { getVideoLibrary } from "@/features/video/queries";
import { VideoLibrary } from "@/features/video/components/video-library";

export const metadata: Metadata = { title: "Studio vidéo" };

export default async function StudioVideoPage({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const user = await requireUser();
  const [projects, { erreur }] = await Promise.all([getVideoLibrary(user.organization.id), searchParams]);
  const readOnly = user.organization.status !== "active";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Studio vidéo"
        description="Assemblez vos vidéos au format des réseaux : découpe, fondus, titre, logo et sous-titres automatiques. Le montage se fait sur votre appareil."
        actions={
          <form action={createVideoProjectAction}>
            <SubmitButton pendingLabel="Création…" disabled={readOnly}>
              <Clapperboard aria-hidden /> Nouvelle vidéo
            </SubmitButton>
          </form>
        }
      />
      {erreur && (
        <p role="alert" className="text-sm text-destructive">
          Le projet n&apos;a pas pu être créé. Réessayez.
        </p>
      )}
      <VideoLibrary projects={projects} />
    </div>
  );
}
