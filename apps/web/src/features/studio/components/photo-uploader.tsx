"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { registerPhotoAction } from "../actions";
import { FileError, preparePhoto, uploadPair } from "../client-files";

/** Import de photos (plusieurs à la fois), y compris HEIC d'iPhone. */
export function PhotoUploader({ organizationId, disabled }: { organizationId: string; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  async function onFiles(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, 20);
    if (files.length === 0) return;
    setErrors([]);
    setProgress({ done: 0, total: files.length });
    const failed: string[] = [];
    let ok = 0;
    for (const [i, file] of files.entries()) {
      try {
        const p = await preparePhoto(file);
        const up = await uploadPair(organizationId, p.full, p.thumb, p.mime);
        const res = await registerPhotoAction({
          path: up.path,
          thumbPath: up.thumbPath,
          filename: file.name,
          mime: p.mime,
          size: p.full.size,
          width: p.width,
          height: p.height,
        });
        if (!res.ok) {
          await up.undo();
          throw new FileError(res.error);
        }
        ok++;
      } catch (e) {
        failed.push(e instanceof FileError ? e.message : `« ${file.name} » : l'import a échoué.`);
      }
      setProgress({ done: i + 1, total: files.length });
    }
    setProgress(null);
    setErrors(failed);
    if (input.current) input.current.value = "";
    if (ok > 0) {
      toast.success(ok > 1 ? `${ok} photos importées.` : "Photo importée.");
      router.refresh();
    }
  }

  return (
    <div className="max-w-xs space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        multiple
        className="sr-only"
        id="import-photos"
        data-testid="import-photos"
        onChange={(e) => onFiles(e.target.files)}
        disabled={disabled || !!progress}
      />
      <Button type="button" onClick={() => input.current?.click()} disabled={disabled || !!progress}>
        {progress ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />}
        {progress ? `Import en cours… ${progress.done}/${progress.total}` : "Importer des photos"}
      </Button>
      <p className="text-xs text-muted-foreground">
        JPEG, PNG, WEBP ou HEIC (iPhone), 20 photos à la fois. La position GPS et les autres métadonnées sont retirées.
      </p>
      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 text-sm text-destructive">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
