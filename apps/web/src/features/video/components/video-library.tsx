"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Download, Film, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trashVideoProjectAction } from "../actions";
import { formatTime } from "../edit-state";
import { forgetLocalCopies } from "../local-files";
import type { VideoProjectItem } from "../queries";

export function VideoLibrary({ projects }: { projects: VideoProjectItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  if (projects.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
        <Clapperboard className="size-8 text-turquoise-strong" aria-hidden />
        <p className="font-medium">Aucune vidéo pour l&apos;instant</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Cliquez sur « Nouvelle vidéo », ajoutez vos clips filmés au téléphone, et obtenez une vidéo verticale prête à publier,
          avec sous-titres.
        </p>
      </div>
    );

  const remove = (p: VideoProjectItem) => {
    if (!window.confirm(`Supprimer la vidéo « ${p.title} » ?`)) return;
    start(async () => {
      const res = await trashVideoProjectAction(p.id);
      if (!res.ok) return void toast.error(res.error);
      void forgetLocalCopies(p.id);
      toast.success("Vidéo supprimée.");
      router.refresh();
    });
  };

  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" data-testid="liste-videos">
      {projects.map((p) => (
        <li key={p.id} className="overflow-hidden rounded-xl border bg-card">
          <Link href={`/studio-video/${p.id}`} className="relative flex aspect-[4/5] items-center justify-center bg-muted">
            {p.thumbUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire du stockage privé
              <img src={p.thumbUrl} alt={p.title} loading="lazy" className="size-full object-cover" />
            ) : (
              <Film className="size-8 text-muted-foreground" aria-hidden />
            )}
            {p.duration !== null && (
              <Badge className="absolute bottom-2 right-2 bg-navy/85 text-white">{formatTime(Number(p.duration))}</Badge>
            )}
          </Link>
          <div className="space-y-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{p.title}</p>
              <Badge variant="outline">{p.format}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {p.clips} clip{p.clips > 1 ? "s" : ""} · {p.downloadUrl ? "vidéo créée" : "brouillon"}
            </p>
            <div className="flex gap-1">
              <Button asChild size="sm" variant="outline" className="flex-1">
                <Link href={`/studio-video/${p.id}`}>
                  <Pencil aria-hidden /> Ouvrir
                </Link>
              </Button>
              {p.downloadUrl && (
                <Button asChild size="sm" variant="ghost" aria-label={`Télécharger ${p.title}`} title="Télécharger">
                  <a href={`${p.downloadUrl}&download=${encodeURIComponent(p.title)}.mp4`}>
                    <Download aria-hidden />
                  </a>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                aria-label={`Supprimer ${p.title}`}
                title="Supprimer"
                onClick={() => remove(p)}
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
