import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { getStudioAiContext, getStudioLibrary } from "@/features/studio/queries";
import { CreateAiImage } from "@/features/studio/components/ai-tools";
import { PhotoUploader } from "@/features/studio/components/photo-uploader";
import { PhotosGrid, VisualsGrid } from "@/features/studio/components/studio-library";

export const metadata: Metadata = { title: "Studio photo" };
/** Les outils IA (retouche, création) peuvent prendre jusqu'à une minute. */
export const maxDuration = 120;

export default async function StudioPhotoPage() {
  const user = await requireUser();
  const [{ photos, visuals }, ai] = await Promise.all([
    getStudioLibrary(user.organization.id),
    getStudioAiContext(user.organization.id),
  ]);
  const readOnly = user.organization.status !== "active";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Studio photo"
        description="Recadrez vos photos aux formats des réseaux, retouchez-les et ajoutez texte et logo aux couleurs de votre marque."
        actions={
          <div className="flex flex-wrap gap-2">
            <CreateAiImage ai={ai} disabled={readOnly} />
            <PhotoUploader organizationId={user.organization.id} disabled={readOnly} />
          </div>
        }
      />
      <section aria-labelledby="mes-visuels" className="space-y-4">
        <h2 id="mes-visuels" className="text-lg font-semibold">
          Mes visuels <span className="text-sm font-normal text-muted-foreground">({visuals.length})</span>
        </h2>
        <VisualsGrid visuals={visuals} />
      </section>
      <section aria-labelledby="mes-photos" className="space-y-4">
        <h2 id="mes-photos" className="text-lg font-semibold">
          Mes photos <span className="text-sm font-normal text-muted-foreground">({photos.length})</span>
        </h2>
        <PhotosGrid photos={photos} ai={ai} readOnly={readOnly} />
      </section>
    </div>
  );
}
