"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Coins, Eraser, Loader2, Maximize2, Sparkles, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { runAiPhotoAction } from "../ai-actions";
import { UPSCALE_MAX_SOURCE_SIDE, aiAspectRatios, type AiPhotoInput } from "../ai-schemas";
import type { PhotoItem, StudioAiContext } from "../queries";

type Operation = AiPhotoInput["operation"];
type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

const WAIT: Record<Operation, string> = {
  "image.remove_background": "Détourage en cours…",
  "image.upscale": "Amélioration en cours…",
  "image.edit": "Retouche en cours (jusqu'à une minute)…",
  "image.generate": "Création en cours (jusqu'à une minute)…",
};

const DONE: Record<Operation, string> = {
  "image.remove_background": "Photo détourée : elle a été ajoutée à vos photos.",
  "image.upscale": "Résolution améliorée : la nouvelle image a été ajoutée à vos photos.",
  "image.edit": "Photo retouchée : elle a été ajoutée à vos photos.",
  "image.generate": "Image créée : elle a été ajoutée à vos photos.",
};

/** Lance une opération IA ; une clé unique par clic évite tout double débit. */
function useAiRun(onDone?: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [running, setRunning] = useState<Operation | null>(null);
  const run = (input: DistributiveOmit<AiPhotoInput, "key">) => {
    setRunning(input.operation);
    start(async () => {
      const res = await runAiPhotoAction({ ...input, key: crypto.randomUUID() } as AiPhotoInput);
      setRunning(null);
      if (res.ok) {
        toast.success(DONE[input.operation]);
        onDone?.();
        router.refresh();
      } else toast.error(res.error);
    });
  };
  return { pending, running, run };
}

function Cost({ cost, balance }: { cost: number | null; balance: number }) {
  if (cost === null) return <span className="text-xs text-muted-foreground">Momentanément indisponible</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Coins className="size-3.5 text-turquoise-strong" aria-hidden />
      {cost} crédit{cost > 1 ? "s" : ""}
      {balance < cost && <span className="text-destructive"> — solde insuffisant</span>}
    </span>
  );
}

const usable = (cost: number | null, balance: number) => cost !== null && balance >= cost;

function AiNotice() {
  return (
    <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
      Le résultat est enregistré comme une nouvelle image, marquée « Généré par IA » ; votre photo d&apos;origine
      n&apos;est jamais modifiée. En cas d&apos;échec, aucun crédit n&apos;est débité.
    </p>
  );
}

/** Panneau « Outils IA » d'une photo : détourer, améliorer la résolution, retoucher. */
export function PhotoAiTools({ photo, ai, disabled }: { photo: PhotoItem; ai: StudioAiContext; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [ratio, setRatio] = useState("auto");
  const { pending, running, run } = useAiRun(() => setOpen(false));
  const tooLarge = Math.max(photo.width ?? 0, photo.height ?? 0) > UPSCALE_MAX_SOURCE_SIDE;
  const { balance, costs } = ai;

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline" disabled={disabled} aria-label="Outils IA" title="Outils IA">
          <Sparkles aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-md" data-testid="outils-ia">
        <SheetHeader>
          <SheetTitle>Outils IA</SheetTitle>
          <SheetDescription>
            Solde : <strong>{balance.toLocaleString("fr-FR")} crédits</strong>
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          {photo.thumbUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire du stockage privé
            <img src={photo.thumbUrl} alt="" className="max-h-48 w-full rounded-lg bg-muted object-contain" />
          )}

          <section className="space-y-2 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-medium">
                <Eraser className="size-4 text-turquoise-strong" aria-hidden /> Détourer
              </h3>
              <Cost cost={costs["image.remove_background"]} balance={balance} />
            </div>
            <p className="text-xs text-muted-foreground">Supprime le fond et garde le sujet, sur fond transparent (PNG).</p>
            <Button
              size="sm"
              className="w-full"
              disabled={pending || !usable(costs["image.remove_background"], balance)}
              onClick={() => run({ operation: "image.remove_background", sourceId: photo.id })}
            >
              {running === "image.remove_background" ? <Loader2 className="animate-spin" aria-hidden /> : <Eraser aria-hidden />}
              {running === "image.remove_background" ? WAIT["image.remove_background"] : "Détourer la photo"}
            </Button>
          </section>

          <section className="space-y-2 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-medium">
                <Maximize2 className="size-4 text-turquoise-strong" aria-hidden /> Améliorer la résolution
              </h3>
              <Cost cost={costs["image.upscale"]} balance={balance} />
            </div>
            <p className="text-xs text-muted-foreground">
              {tooLarge
                ? `Cette photo est déjà en haute résolution (${photo.width}×${photo.height}) : inutile de l'agrandir.`
                : "Agrandit une petite photo et la rend plus nette (idéal pour une image récupérée sur le web ou une capture)."}
            </p>
            <Button
              size="sm"
              className="w-full"
              disabled={pending || tooLarge || !usable(costs["image.upscale"], balance)}
              onClick={() => run({ operation: "image.upscale", sourceId: photo.id })}
            >
              {running === "image.upscale" ? <Loader2 className="animate-spin" aria-hidden /> : <Maximize2 aria-hidden />}
              {running === "image.upscale" ? WAIT["image.upscale"] : "Améliorer la résolution"}
            </Button>
          </section>

          <form
            className="space-y-2 rounded-xl border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              run({ operation: "image.edit", sourceId: photo.id, instruction, aspectRatio: ratio as "auto" });
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-medium">
                <WandSparkles className="size-4 text-turquoise-strong" aria-hidden /> Retoucher
              </h3>
              <Cost cost={costs["image.edit"]} balance={balance} />
            </div>
            <Label htmlFor={`retouche-${photo.id}`} className="text-xs text-muted-foreground">
              Décrivez la modification souhaitée
            </Label>
            <Textarea
              id={`retouche-${photo.id}`}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Ex. : remplacer le fond par une cuisine lumineuse, retirer la personne à gauche…"
            />
            <Label htmlFor={`format-${photo.id}`} className="text-xs text-muted-foreground">
              Format
            </Label>
            <NativeSelect id={`format-${photo.id}`} value={ratio} onChange={(e) => setRatio(e.target.value)}>
              <option value="auto">Identique à la photo</option>
              {aiAspectRatios.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </NativeSelect>
            <Button
              type="submit"
              size="sm"
              className="w-full"
              disabled={pending || instruction.trim().length < 3 || !usable(costs["image.edit"], balance)}
            >
              {running === "image.edit" ? <Loader2 className="animate-spin" aria-hidden /> : <WandSparkles aria-hidden />}
              {running === "image.edit" ? WAIT["image.edit"] : "Retoucher la photo"}
            </Button>
          </form>

          <AiNotice />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Bouton et panneau « Créer une image avec l'IA » (à partir d'une description). */
export function CreateAiImage({ ai, disabled }: { ai: StudioAiContext; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [ratio, setRatio] = useState("1:1");
  const { pending, running, run } = useAiRun(() => {
    setOpen(false);
    setDescription("");
  });
  const cost = ai.costs["image.generate"];

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <SheetTrigger asChild>
        <Button variant="outline" disabled={disabled}>
          <Sparkles aria-hidden /> Créer avec l&apos;IA
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-md" data-testid="creer-ia">
        <SheetHeader>
          <SheetTitle>Créer une image avec l&apos;IA</SheetTitle>
          <SheetDescription>
            Solde : <strong>{ai.balance.toLocaleString("fr-FR")} crédits</strong>
          </SheetDescription>
        </SheetHeader>
        <form
          className="space-y-3 px-4 pb-6"
          onSubmit={(e) => {
            e.preventDefault();
            run({ operation: "image.generate", description, aspectRatio: ratio as "1:1" });
          }}
        >
          <Label htmlFor="description-ia">Décrivez l&apos;image souhaitée</Label>
          <Textarea
            id="description-ia"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            rows={4}
            placeholder="Ex. : un bouquet de pivoines roses sur une table en bois clair, lumière du matin"
          />
          <p className="text-xs text-muted-foreground">
            Conseil : décrivez le sujet, le décor et l&apos;ambiance. L&apos;IA n&apos;ajoute ni texte ni logo : vous
            pourrez les poser ensuite dans l&apos;éditeur.
          </p>
          <Label htmlFor="format-ia">Format</Label>
          <NativeSelect id="format-ia" value={ratio} onChange={(e) => setRatio(e.target.value)}>
            {aiAspectRatios.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </NativeSelect>
          <div className="flex items-center justify-between gap-2">
            <Cost cost={cost} balance={ai.balance} />
          </div>
          <Button
            type="submit"
            className="w-full"
            disabled={pending || description.trim().length < 3 || !usable(cost, ai.balance)}
          >
            {running ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
            {running ? WAIT["image.generate"] : "Créer l'image"}
          </Button>
          <AiNotice />
        </form>
      </SheetContent>
    </Sheet>
  );
}
