"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Eye, Loader2, RotateCcw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { cn } from "@/lib/utils";
import { saveVisualAction } from "../actions";
import { thumbnailOf, uploadPair, FileError } from "../client-files";
import {
  applyTemplate,
  aspectRatioKeys,
  aspectRatios,
  defaultAdjust,
  defaultEditState,
  templates,
  type BrandColors,
  type EditState,
  type TemplateKey,
} from "../edit-state";
import { autoEnhance, computeCrop, luminanceHistogram } from "../image-ops";
import { canvasToBlob, loadImage, renderVisual } from "../render";

type Props = {
  organizationId: string;
  projectId: string | null;
  sourceId: string;
  sourceUrl: string;
  title: string;
  initialState: EditState | null;
  brand: { colors: BrandColors; logoUrl: string | null; name: string | null };
};

const PREVIEW_MAX = 640;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-xl border bg-card p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function Range({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v: number) => `${v}`,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <Label htmlFor={id}>{label}</Label>
        <span className="tabular-nums text-muted-foreground">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-turquoise-strong"
      />
    </div>
  );
}

function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-lg border px-2.5 py-1 text-sm transition-colors",
            value === o.value ? "border-turquoise bg-turquoise-soft font-medium" : "hover:bg-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PhotoEditor(props: Props) {
  const { brand } = props;
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, setState] = useState<EditState>(() => props.initialState ?? defaultEditState(brand.colors));
  const [title, setTitle] = useState(props.title);
  const [compare, setCompare] = useState(false);
  const [busy, startBusy] = useTransition();
  const [projectId, setProjectId] = useState(props.projectId);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    let alive = true;
    loadImage(props.sourceUrl)
      .then((img) => alive && setPhoto(img))
      .catch(() => alive && setLoadError("La photo n'a pas pu être chargée. Rechargez la page."));
    if (brand.logoUrl)
      loadImage(brand.logoUrl)
        .then((img) => alive && setLogo(img))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [props.sourceUrl, brand.logoUrl]);

  const out = aspectRatios[state.ratio];
  const previewScale = Math.min(1, PREVIEW_MAX / Math.max(out.w, out.h));

  // Aperçu redessiné à chaque modification (une fois par image affichée).
  useEffect(() => {
    if (!photo || !canvas.current) return;
    const frame = requestAnimationFrame(() => {
      const shown = compare
        ? { ...state, adjust: { ...defaultAdjust }, text: { ...state.text, content: "" }, logo: { ...state.logo, enabled: false } }
        : state;
      renderVisual(canvas.current!, photo, logo, shown, previewScale);
    });
    return () => cancelAnimationFrame(frame);
  }, [photo, logo, state, compare, previewScale]);

  const update = useCallback(<K extends keyof EditState>(key: K, value: Partial<EditState[K]> | EditState[K]) => {
    setState((s) => ({
      ...s,
      [key]: typeof value === "object" && value !== null && !Array.isArray(value) ? { ...(s[key] as object), ...value } : value,
    }));
  }, []);

  // Déplacement du cadrage à la souris ou au doigt.
  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx: state.crop.cx, cy: state.crop.cy };
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drag.current || !photo) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const c = computeCrop(photo.naturalWidth, photo.naturalHeight, out.w, out.h, state.crop.zoom, state.crop.cx, state.crop.cy);
    const dx = ((e.clientX - drag.current.x) / rect.width) * (c.sw / photo.naturalWidth);
    const dy = ((e.clientY - drag.current.y) / rect.height) * (c.sh / photo.naturalHeight);
    const next = computeCrop(photo.naturalWidth, photo.naturalHeight, out.w, out.h, state.crop.zoom, drag.current.cx - dx, drag.current.cy - dy);
    update("crop", { cx: next.cx, cy: next.cy });
  }
  function onPointerUp() {
    drag.current = null;
  }

  function onAutoEnhance() {
    if (!photo) return;
    const tmp = document.createElement("canvas");
    renderVisual(tmp, photo, null, { ...state, adjust: { ...defaultAdjust }, text: { ...state.text, content: "" } }, 0.25);
    const data = tmp.getContext("2d")!.getImageData(0, 0, tmp.width, tmp.height).data;
    update("adjust", autoEnhance(luminanceHistogram(data, 2)));
    toast.success("Amélioration automatique appliquée. Ajustez si besoin.");
  }

  async function renderFull(): Promise<HTMLCanvasElement> {
    const full = document.createElement("canvas");
    renderVisual(full, photo!, logo, state, 1);
    return full;
  }

  function onSave() {
    if (!photo) return;
    startBusy(async () => {
      try {
        const full = await renderFull();
        const blob = await canvasToBlob(full, "image/jpeg", 0.92);
        const thumb = await thumbnailOf(full);
        const up = await uploadPair(props.organizationId, blob, thumb, "image/jpeg");
        const res = await saveVisualAction({
          projectId,
          sourceId: props.sourceId,
          title: title.trim() || "Visuel",
          path: up.path,
          thumbPath: up.thumbPath,
          mime: "image/jpeg",
          size: blob.size,
          width: full.width,
          height: full.height,
          editState: state,
        });
        if (!res.ok) {
          await up.undo();
          toast.error(res.error);
          return;
        }
        toast.success("Visuel enregistré dans votre studio.");
        if (!projectId) {
          setProjectId(res.data.projectId);
          router.replace(`/studio-photo/${res.data.projectId}`);
        } else router.refresh();
      } catch (e) {
        toast.error(e instanceof FileError ? e.message : "L'enregistrement a échoué. Veuillez réessayer.");
      }
    });
  }

  function onDownload() {
    if (!photo) return;
    startBusy(async () => {
      const blob = await canvasToBlob(await renderFull(), "image/jpeg", 0.92);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(title.trim() || "visuel").replace(/[\\/:*?"<>|]+/g, "-")}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });
  }

  const swatches = useMemo(
    () => [...new Set([brand.colors.primary, brand.colors.secondary, brand.colors.accent, "#ffffff", "#0b1f3a", "#000000"])],
    [brand.colors],
  );

  if (loadError) return <p role="alert" className="text-destructive">{loadError}</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="flex min-h-[320px] items-center justify-center rounded-xl border bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-[length:20px_20px] p-4">
          {!photo && <Loader2 className="size-8 animate-spin text-muted-foreground" aria-label="Chargement de la photo" />}
          <canvas
            ref={canvas}
            data-testid="apercu-visuel"
            role="img"
            aria-label={`Aperçu du visuel, format ${out.label}`}
            className={cn("max-h-[70vh] max-w-full touch-none rounded-md shadow-md", photo ? "cursor-grab active:cursor-grabbing" : "hidden")}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Faites glisser la photo pour la cadrer. Export : {out.w} × {out.h} px.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={compare}
            onPointerDown={() => setCompare(true)}
            onPointerUp={() => setCompare(false)}
            onPointerLeave={() => setCompare(false)}
            onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setCompare(true)}
            onKeyUp={() => setCompare(false)}
          >
            <Eye aria-hidden /> Maintenir pour voir l&apos;original
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="titre-visuel">Nom du visuel</Label>
          <Input id="titre-visuel" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </div>

        <Section title="Format">
          <Choice
            label="Format"
            value={state.ratio}
            onChange={(ratio) => setState((s) => ({ ...s, ratio, crop: { ...s.crop } }))}
            options={aspectRatioKeys.map((k) => ({ value: k, label: aspectRatios[k].label }))}
          />
          <p className="text-xs text-muted-foreground">{out.hint}</p>
        </Section>

        <Section title="Cadrage">
          <Range id="zoom" label="Zoom" value={state.crop.zoom} min={1} max={4} step={0.05} onChange={(zoom) => update("crop", { zoom })} format={(v) => `×${v.toFixed(2)}`} />
          <Range id="pos-x" label="Position horizontale" value={Math.round(state.crop.cx * 100)} min={0} max={100} onChange={(v) => update("crop", { cx: v / 100 })} format={(v) => `${v} %`} />
          <Range id="pos-y" label="Position verticale" value={Math.round(state.crop.cy * 100)} min={0} max={100} onChange={(v) => update("crop", { cy: v / 100 })} format={(v) => `${v} %`} />
        </Section>

        <Section title="Retouches">
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={onAutoEnhance} disabled={!photo}>
              <Sparkles aria-hidden /> Amélioration automatique
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => update("adjust", { ...defaultAdjust })}>
              <RotateCcw aria-hidden /> Réinitialiser
            </Button>
          </div>
          <Range id="luminosite" label="Luminosité" value={state.adjust.brightness} min={50} max={150} onChange={(brightness) => update("adjust", { brightness })} format={(v) => `${v - 100 > 0 ? "+" : ""}${v - 100}`} />
          <Range id="contraste" label="Contraste" value={state.adjust.contrast} min={50} max={150} onChange={(contrast) => update("adjust", { contrast })} format={(v) => `${v - 100 > 0 ? "+" : ""}${v - 100}`} />
          <Range id="saturation" label="Couleurs" value={state.adjust.saturation} min={0} max={200} onChange={(saturation) => update("adjust", { saturation })} format={(v) => `${v - 100 > 0 ? "+" : ""}${v - 100}`} />
          <Range id="nettete" label="Netteté" value={state.adjust.sharpness} min={0} max={100} onChange={(sharpness) => update("adjust", { sharpness })} />
        </Section>

        <Section title="Gabarits aux couleurs de votre marque">
          <div className="grid grid-cols-2 gap-2">
            {templates.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={state.template === t.key}
                onClick={() => setState((s) => applyTemplate(s, t.key as TemplateKey, brand.colors, !!logo))}
                className={cn(
                  "rounded-lg border p-2 text-left text-sm transition-colors",
                  state.template === t.key ? "border-turquoise bg-turquoise-soft" : "hover:bg-muted",
                )}
              >
                <span className="font-medium">{t.label}</span>
                <span className="block text-xs text-muted-foreground">{t.description}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Texte">
          <div className="space-y-1.5">
            <Label htmlFor="texte-visuel">Texte sur l&apos;image</Label>
            <Textarea id="texte-visuel" value={state.text.content} onChange={(e) => update("text", { content: e.target.value })} maxLength={200} rows={2} placeholder="Ex. : Nouvelle collection disponible" />
          </div>
          <Choice label="Position du texte" value={state.text.position} onChange={(position) => update("text", { position })} options={[{ value: "top", label: "Haut" }, { value: "center", label: "Centre" }, { value: "bottom", label: "Bas" }]} />
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="taille-texte">Taille</Label>
              <NativeSelect id="taille-texte" value={state.text.size} onChange={(e) => update("text", { size: e.target.value as EditState["text"]["size"] })}>
                <option value="s">Petite</option>
                <option value="m">Moyenne</option>
                <option value="l">Grande</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="police-texte">Police</Label>
              <NativeSelect id="police-texte" value={state.text.font} onChange={(e) => update("text", { font: e.target.value as EditState["text"]["font"] })}>
                <option value="sans">Moderne</option>
                <option value="serif">Élégante</option>
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="fond-texte">Fond du texte</Label>
            <NativeSelect id="fond-texte" value={state.text.background} onChange={(e) => update("text", { background: e.target.value as EditState["text"]["background"] })}>
              <option value="band">Bandeau</option>
              <option value="box">Encadré</option>
              <option value="none">Aucun (ombre légère)</option>
            </NativeSelect>
          </div>
          {(["color", "backgroundColor"] as const).map((key) => (
            <div key={key} className="space-y-1">
              <p className="text-sm font-medium">{key === "color" ? "Couleur du texte" : "Couleur du fond"}</p>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={key === "color" ? "Couleur du texte" : "Couleur du fond"}>
                {swatches.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={state.text[key] === c}
                    aria-label={c}
                    title={c}
                    onClick={() => update("text", { [key]: c })}
                    className={cn("size-7 rounded-full border-2", state.text[key] === c ? "border-turquoise-strong ring-2 ring-turquoise/40" : "border-border")}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          ))}
        </Section>

        <Section title="Logo">
          {brand.logoUrl ? (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={state.logo.enabled} onChange={(e) => update("logo", { enabled: e.target.checked })} className="size-4 accent-turquoise-strong" />
                Afficher mon logo
              </label>
              <Choice
                label="Position du logo"
                value={state.logo.position}
                onChange={(position) => update("logo", { position })}
                options={[
                  { value: "top-left", label: "Haut gauche" },
                  { value: "top-right", label: "Haut droite" },
                  { value: "bottom-left", label: "Bas gauche" },
                  { value: "bottom-right", label: "Bas droite" },
                ]}
              />
              <Range id="taille-logo" label="Taille du logo" value={state.logo.size} min={5} max={40} onChange={(size) => update("logo", { size })} format={(v) => `${v} %`} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Ajoutez votre logo dans{" "}
              <Link href="/entreprise" className="font-medium text-turquoise-strong underline">
                le profil de votre entreprise
              </Link>{" "}
              pour le placer sur vos visuels.
            </p>
          )}
        </Section>

        <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-background/95 py-3 backdrop-blur">
          <Button type="button" onClick={onSave} disabled={!photo || busy} className="flex-1">
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            {projectId ? "Enregistrer les modifications" : "Enregistrer le visuel"}
          </Button>
          <Button type="button" variant="outline" onClick={onDownload} disabled={!photo || busy}>
            <Download aria-hidden /> Télécharger
          </Button>
        </div>
      </div>
    </div>
  );
}
