import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { getEditorData } from "../queries";
import { PhotoEditor } from "./photo-editor";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Page d'édition, pour un nouveau visuel (à partir d'une photo) ou un visuel existant. */
export async function EditorPage(ref: { photoId?: string; projectId?: string }) {
  const user = await requireUser();
  const id = ref.photoId ?? ref.projectId;
  if (!id || !UUID.test(id)) notFound();
  const data = await getEditorData(user.organization.id, ref);
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/studio-photo">
          <ArrowLeft aria-hidden /> Studio photo
        </Link>
      </Button>
      <PageHeader
        title={data.projectId ? "Modifier le visuel" : "Nouveau visuel"}
        description="Votre photo d'origine reste intacte : chaque visuel est enregistré à part."
      />
      <PhotoEditor organizationId={user.organization.id} {...data} />
    </div>
  );
}
