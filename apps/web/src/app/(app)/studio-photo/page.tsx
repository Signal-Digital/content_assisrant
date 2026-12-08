import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { getStudioLibrary } from "@/features/studio/queries";
import { PhotoUploader } from "@/features/studio/components/photo-uploader";
import { PhotosGrid, VisualsGrid } from "@/features/studio/components/studio-library";

export const metadata: Metadata = { title: "Studio photo" };

export default async function StudioPhotoPage() {
  const user = await requireUser();
  const { photos, visuals } = await getStudioLibrary(user.organization.id);
  const readOnly = user.organization.status !== "active";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Studio photo"
        description="Recadrez vos photos aux formats des réseaux, retouchez-les et ajoutez texte et logo aux couleurs de votre marque."
        actions={<PhotoUploader organizationId={user.organization.id} disabled={readOnly} />}
      />
      <section aria-labelledby="mes-visuels" className="space-y-4">
        <h2 id="mes-visuels" className="text-lg font-semibold">
          Mes visuels <span className="text-sm font-normal text-muted-foreground">({visuals.length})</span>
        </h2>
        <VisualsGrid visuals={visuals} />
      </section>
      <section aria-labelledby="mes-photos" className="space-y-4">
        <h2 id="mes-photos" className="text-lg font-semibold">
          Mes photos d&apos;origine <span className="text-sm font-normal text-muted-foreground">({photos.length})</span>
        </h2>
        <PhotosGrid photos={photos} />
      </section>
    </div>
  );
}
