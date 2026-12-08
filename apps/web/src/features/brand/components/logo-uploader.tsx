"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { LOGO_MAX_BYTES, LOGO_TYPES } from "../schemas";
import { removeLogoAction, setLogoAction } from "../actions";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export function LogoUploader({
  organizationId,
  logoUrl,
  readOnly,
}: {
  organizationId: string;
  logoUrl: string | null;
  readOnly?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(logoUrl);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!(LOGO_TYPES as readonly string[]).includes(file.type)) {
      setError("Format non accepté : utilisez une image PNG, JPEG ou WEBP.");
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      setError("Image trop lourde : 2 Mo maximum.");
      return;
    }
    startTransition(async () => {
      const path = `${organizationId}/logo-${crypto.randomUUID()}.${EXT[file.type]}`;
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("brand")
        .upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
      if (uploadError) {
        setError("L'envoi du logo a échoué. Veuillez réessayer.");
        return;
      }
      const result = await setLogoAction(path);
      if (!result.ok) {
        await supabase.storage.from("brand").remove([path]);
        setError(result.error ?? "L'enregistrement du logo a échoué.");
        return;
      }
      setPreview(URL.createObjectURL(file));
      toast.success("Logo enregistré.");
      router.refresh();
    });
  }

  function onRemove() {
    startTransition(async () => {
      const result = await removeLogoAction();
      if (!result.ok) {
        setError(result.error ?? "La suppression a échoué.");
        return;
      }
      setPreview(null);
      toast.success("Logo supprimé.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex size-24 items-center justify-center overflow-hidden rounded-xl border bg-white">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
            <img src={preview} alt="Logo de l'entreprise" className="size-full object-contain p-2" />
          ) : (
            <ImagePlus className="size-7 text-muted-foreground" aria-hidden />
          )}
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept={LOGO_TYPES.join(",")}
              className="sr-only"
              id="logo-file"
              aria-label="Choisir un logo"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button type="button" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />}
              {preview ? "Changer le logo" : "Ajouter un logo"}
            </Button>
            {preview && (
              <Button type="button" variant="ghost" disabled={pending} onClick={onRemove}>
                <Trash2 aria-hidden /> Supprimer
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">PNG, JPEG ou WEBP, 2 Mo maximum. Un fond transparent (PNG) est idéal.</p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
