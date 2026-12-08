import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { getVideoEditorData } from "@/features/video/queries";
import { VideoEditor } from "@/features/video/components/video-editor";

export const metadata: Metadata = { title: "Montage vidéo" };
/** La transcription d'une vidéo de 3 minutes peut prendre quelques dizaines de secondes. */
export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function VideoProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requireUser();
  const data = await getVideoEditorData(user.organization.id, id);
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/studio-video">
          <ArrowLeft aria-hidden /> Studio vidéo
        </Link>
      </Button>
      <PageHeader
        title="Montage vidéo"
        description="Vos vidéos d'origine restent sur votre appareil : seule la vidéo finale est enregistrée dans votre studio."
      />
      <VideoEditor organizationId={user.organization.id} {...data} />
    </div>
  );
}
