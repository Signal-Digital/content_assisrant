"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, ImageIcon, Pencil, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trashPhotoAction, trashVisualAction } from "../actions";
import type { PhotoItem, StudioAiContext, VisualItem } from "../queries";
import { PhotoAiTools } from "./ai-tools";

/** Mention de transparence (règlement européen sur l'IA) sur toute image produite par l'IA. */
function AiBadge({ label = "Généré par IA" }: { label?: string }) {
  return (
    <Badge className="absolute left-2 top-2 gap-1 bg-navy/85 text-white" data-testid="badge-ia">
      <Sparkles className="size-3" aria-hidden /> {label}
    </Badge>
  );
}

function Thumb({ url, alt }: { url: string | null; alt: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire du stockage privé
    <img src={url} alt={alt} loading="lazy" className="size-full object-cover" />
  ) : (
    <ImageIcon className="size-8 text-muted-foreground" aria-hidden />
  );
}

function useTrash() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, message: string) => {
    if (!window.confirm(message)) return;
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success("Élément supprimé.");
        router.refresh();
      } else toast.error(res.error ?? "La suppression a échoué.");
    });
  };
  return { pending, run };
}

export function VisualsGrid({ visuals }: { visuals: VisualItem[] }) {
  const { pending, run } = useTrash();
  if (visuals.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
        <Wand2 className="size-8 text-turquoise-strong" aria-hidden />
        <p className="font-medium">Aucun visuel pour l&apos;instant</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Importez une photo puis cliquez sur « Créer un visuel » : recadrage, retouches, texte et logo en quelques clics.
        </p>
      </div>
    );
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" data-testid="liste-visuels">
      {visuals.map((v) => (
        <li key={v.id} className="overflow-hidden rounded-xl border bg-card">
          <Link href={`/studio-photo/${v.id}`} className="relative flex aspect-square items-center justify-center bg-muted">
            <Thumb url={v.thumbUrl} alt={v.title} />
            {v.aiGenerated && <AiBadge />}
          </Link>
          <div className="space-y-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{v.title}</p>
              <Badge variant="outline">{v.ratio.replace(".", ",")}</Badge>
            </div>
            <div className="flex gap-1">
              <Button asChild size="sm" variant="outline" className="flex-1">
                <Link href={`/studio-photo/${v.id}`}>
                  <Pencil aria-hidden /> Modifier
                </Link>
              </Button>
              {v.downloadUrl && (
                <Button asChild size="sm" variant="ghost" aria-label={`Télécharger ${v.title}`} title="Télécharger">
                  <a href={`${v.downloadUrl}&download=${encodeURIComponent(v.title)}.jpg`}>
                    <Download aria-hidden />
                  </a>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                aria-label={`Supprimer ${v.title}`}
                title="Supprimer"
                onClick={() => run(() => trashVisualAction(v.id), `Supprimer le visuel « ${v.title} » ?`)}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PhotosGrid({ photos, ai, readOnly }: { photos: PhotoItem[]; ai: StudioAiContext; readOnly?: boolean }) {
  const { pending, run } = useTrash();
  if (photos.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
        <ImageIcon className="size-8 text-turquoise-strong" aria-hidden />
        <p className="font-medium">Aucune photo importée</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Vos photos d&apos;origine sont conservées ici, intactes, avec les images créées ou retouchées par l&apos;IA.
        </p>
      </div>
    );
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" data-testid="liste-photos">
      {photos.map((p) => (
        <li key={p.id} className="overflow-hidden rounded-xl border bg-card">
          <div className="checkerboard relative flex aspect-square items-center justify-center bg-muted">
            <Thumb url={p.thumbUrl} alt={p.aiLabel ?? p.filename ?? "Photo"} />
            {p.aiGenerated && <AiBadge />}
          </div>
          <div className="space-y-2 p-3">
            <p className="truncate text-xs text-muted-foreground" title={p.aiLabel ?? p.filename ?? undefined}>
              {p.aiLabel ?? p.filename ?? "Photo"} {p.width && p.height ? `· ${p.width}×${p.height}` : ""}
            </p>
            <div className="flex gap-1">
              <Button asChild size="sm" className="flex-1">
                <Link href={`/studio-photo/nouveau?photo=${p.id}`}>
                  <Wand2 aria-hidden /> Créer un visuel
                </Link>
              </Button>
              <PhotoAiTools photo={p} ai={ai} disabled={readOnly} />
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                aria-label="Supprimer la photo"
                title="Supprimer"
                onClick={() => run(() => trashPhotoAction(p.id), "Supprimer cette photo ? Les visuels déjà créés sont conservés.")}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
