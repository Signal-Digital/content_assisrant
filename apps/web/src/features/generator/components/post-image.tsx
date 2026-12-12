"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Coins, Download, ImageIcon, Loader2, Palette, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/components/forms/form-message";
import { generatePostImageAction } from "../actions";

export type PostImageView = { id: string; url: string; downloadUrl: string; width: number | null; height: number | null };

type Props = {
  postId: string;
  image: PostImageView | null;
  /** Lancement automatique (case cochée à la rédaction) : clé stable, un rechargement ne paie pas deux fois. */
  autoKey: string | null;
  cost: number | null;
  balance: number;
};

/**
 * Image d'illustration d'une publication : création par l'IA (automatique si la case a été cochée),
 * aperçu, téléchargement, retouche dans le Studio photo, nouvelle proposition.
 */
export function PostImage({ postId, image, autoKey, cost, balance }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const create = (key: string) => {
    setError(null);
    startTransition(async () => {
      const res = await generatePostImageAction({ postId, key });
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  };

  useEffect(() => {
    if (autoKey && !image && !started.current) {
      started.current = true;
      create(autoKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoKey, image]);

  const enough = cost !== null && balance >= cost;
  const costLabel = cost !== null ? `${cost} crédit${cost > 1 ? "s" : ""}` : null;

  return (
    <Card data-testid="image-publication">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ImageIcon className="size-4 text-turquoise-strong" aria-hidden /> Image d&apos;illustration
        </CardTitle>
        <CardDescription>
          Image d&apos;ambiance créée par IA. Pour montrer vos produits, une vraie photo retouchée dans le Studio rend souvent
          mieux.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {pending ? (
          <div
            className="flex aspect-[4/5] max-w-sm flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/40 p-6 text-center text-sm text-muted-foreground"
            role="status"
            data-testid="image-en-cours"
          >
            <Loader2 className="size-6 animate-spin text-turquoise-strong" aria-hidden />
            Création de l&apos;image en cours… (environ 20 secondes)
          </div>
        ) : image ? (
          <figure className="max-w-sm space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire du stockage privé */}
            <img
              src={image.url}
              alt="Image d'illustration créée par IA pour cette publication"
              width={image.width ?? undefined}
              height={image.height ?? undefined}
              className="w-full rounded-lg border"
              data-testid="image-apercu"
            />
            <figcaption className="text-xs text-muted-foreground">Générée par IA</figcaption>
          </figure>
        ) : null}

        <FormMessage error={error ?? undefined} />

        <div className="flex flex-wrap gap-2">
          {image && !pending && (
            <>
              <Button asChild variant="outline" size="sm">
                <a href={image.downloadUrl} download>
                  <Download aria-hidden /> Télécharger
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/studio-photo/nouveau?photo=${image.id}`}>
                  <Palette aria-hidden /> Ajouter mon logo ou un texte
                </Link>
              </Button>
            </>
          )}
          {cost !== null && !pending && (
            <Button
              type="button"
              size="sm"
              variant={image ? "ghost" : "default"}
              disabled={!enough}
              onClick={() => create(crypto.randomUUID())}
              data-testid="bouton-image"
            >
              {image ? <RefreshCw aria-hidden /> : <Sparkles aria-hidden />}
              {image ? "Proposer une autre image" : "Créer l'image"} ({costLabel})
            </Button>
          )}
        </div>
        {cost !== null && !enough && !pending && (
          <p className="flex items-center gap-1.5 text-sm text-destructive">
            <Coins className="size-4" aria-hidden /> Crédits insuffisants pour créer une image ({costLabel}, solde : {balance}).
          </p>
        )}
      </CardContent>
    </Card>
  );
}
