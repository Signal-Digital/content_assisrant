"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Captions,
  Coins,
  Download,
  FilePlus2,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Choice, Range, Section } from "@/components/forms/editor-controls";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { loadImage } from "@/features/studio/render";
import { registerVideoExportAction, saveVideoProjectAction, transcribeVideoAction } from "../actions";
import {
  MAX_CLIPS,
  MAX_OUTPUT_BYTES,
  MAX_TOTAL_SECONDS,
  MIN_CLIP_SECONDS,
  clipLength,
  clipOffsets,
  formatTime,
  locate,
  timelineSignature,
  totalDuration,
  validateForExport,
  videoFormatKeys,
  videoFormats,
  type Clip,
  type Cue,
  type VideoState,
} from "../edit-state";
import { forgetLocalCopies, keepLocalCopy, readLocalCopy } from "../local-files";
import { VideoError, audioForTranscription, browserSupport, exportVideo, probeClip } from "../media";
import { drawFrame } from "../render-frame";
import type { VideoEditorData } from "../queries";

type Props = VideoEditorData & { organizationId: string };
type Logo = HTMLImageElement | null;

const PREVIEW_SCALE = 1 / 3;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function VideoEditor(props: Props) {
  const router = useRouter();
  const [state, setState] = useState<VideoState>(props.state);
  const [title, setTitle] = useState(props.title);
  const [files, setFiles] = useState<Map<string, File>>(new Map());
  const [support, setSupport] = useState<{ ok: boolean; reason?: string } | null>(null);
  const [logo, setLogo] = useState<Logo>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [balance, setBalance] = useState(props.balance);
  const [exporting, setExporting] = useState<{ p: number; label: string } | null>(null);
  const [result, setResult] = useState<{ url: string; size: number; saved: boolean } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const total = totalDuration(state);
  const update = useCallback((fn: (s: VideoState) => VideoState) => {
    setState((s) => fn(structuredClone(s)));
    setDirty(true);
  }, []);

  // Compatibilité, logo, et fichiers gardés sur l'appareil.
  useEffect(() => {
    void browserSupport().then(setSupport);
    if (props.brand.logoUrl) loadImage(props.brand.logoUrl).then(setLogo).catch(() => setLogo(null));
  }, [props.brand.logoUrl]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const found = new Map<string, File>();
      for (const c of props.state.clips) {
        const f = await readLocalCopy(props.projectId, c.id, c.name);
        if (f && f.size === c.size) found.set(c.id, f);
      }
      if (alive && found.size) setFiles((m) => new Map([...m, ...found]));
    })();
    return () => {
      alive = false;
    };
  }, [props.projectId, props.state.clips]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty || exporting) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, exporting]);

  const missing = state.clips.filter((c) => !files.has(c.id));

  // -------------------------------------------------------------------------
  // Import des clips
  // -------------------------------------------------------------------------
  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    setImporting(true);
    const added: Clip[] = [];
    const newFiles = new Map(files);
    try {
      for (const file of Array.from(list)) {
        if (state.clips.length + added.length >= MAX_CLIPS) {
          toast.error(`${MAX_CLIPS} vidéos au maximum par montage.`);
          break;
        }
        try {
          const info = await probeClip(file);
          const id = crypto.randomUUID();
          added.push({ ...info, id, trimStart: 0, trimEnd: round2(info.duration), muted: false });
          newFiles.set(id, file);
          void keepLocalCopy(props.projectId, id, file);
        } catch (e) {
          toast.error(e instanceof VideoError ? e.message : `« ${file.name} » n'a pas pu être lue.`);
        }
      }
      if (added.length) {
        setFiles(newFiles);
        update((s) => ({ ...s, clips: [...s.clips, ...added] }));
        toast.success(added.length > 1 ? `${added.length} vidéos ajoutées.` : "Vidéo ajoutée.");
      }
    } finally {
      setImporting(false);
    }
  }

  async function relink(clip: Clip, list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    if (file.size !== clip.size) {
      toast.error(`Ce n'est pas le même fichier que « ${clip.name} ».`);
      return;
    }
    setFiles((m) => new Map(m).set(clip.id, file));
    void keepLocalCopy(props.projectId, clip.id, file);
  }

  const setClip = (id: string, patch: Partial<Clip>) =>
    update((s) => ({ ...s, clips: s.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const moveClip = (i: number, d: -1 | 1) =>
    update((s) => {
      const clips = [...s.clips];
      const [c] = clips.splice(i, 1);
      clips.splice(i + d, 0, c!);
      return { ...s, clips };
    });
  const removeClip = (id: string) => update((s) => ({ ...s, clips: s.clips.filter((c) => c.id !== id) }));

  // -------------------------------------------------------------------------
  // Enregistrement, sous-titres, export
  // -------------------------------------------------------------------------
  async function save(silent = false): Promise<boolean> {
    setSaving(true);
    const res = await saveVideoProjectAction({ projectId: props.projectId, title, state });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    setDirty(false);
    void forgetLocalCopies(props.projectId, new Set(state.clips.map((c) => c.id)));
    if (!silent) toast.success("Projet enregistré.");
    return true;
  }

  const minutes = Math.max(1, Math.ceil(total / 60));
  const transcribeCost = props.transcribeCost === null ? null : props.transcribeCost * minutes;
  const signature = timelineSignature(state.clips);
  const subtitlesStale = state.subtitles.cues.length > 0 && state.subtitles.basedOn !== null && state.subtitles.basedOn !== signature;

  async function transcribe() {
    const problem = validateForExport(state) ?? (missing.length ? "Sélectionnez à nouveau les fichiers manquants." : null);
    if (problem) return toast.error(problem);
    if (!state.clips.some((c) => c.hasAudio && !c.muted)) return toast.error("Aucun clip n'a de son à transcrire.");
    setTranscribing(true);
    try {
      const audio = await audioForTranscription(state, files);
      const form = new FormData();
      form.set("projectId", props.projectId);
      form.set("key", crypto.randomUUID());
      form.set("duration", String(total));
      form.set("signature", signature);
      form.set("audio", new File([audio], "son.m4a", { type: "audio/mp4" }));
      const res = await transcribeVideoAction(form);
      if (!res.ok) return toast.error(res.error);
      if (transcribeCost) setBalance((b) => b - transcribeCost);
      update((s) => ({ ...s, subtitles: { ...s.subtitles, enabled: true, cues: res.cues, basedOn: res.basedOn } }));
      toast.success(
        res.cues.length ? `${res.cues.length} sous-titres créés : relisez-les avant l'export.` : "Aucune parole détectée dans la vidéo.",
      );
    } catch (e) {
      toast.error(e instanceof VideoError ? e.message : "La préparation du son a échoué. Réessayez.");
    } finally {
      setTranscribing(false);
    }
  }

  async function runExport() {
    const problem = validateForExport(state) ?? (missing.length ? "Sélectionnez à nouveau les fichiers manquants." : null);
    if (problem) return toast.error(problem);
    if (!title.trim()) return toast.error("Donnez un nom à votre vidéo.");
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting({ p: 0, label: "Préparation…" });
    try {
      const out = await exportVideo({
        state,
        files,
        logo,
        signal: controller.signal,
        onProgress: (p, label) => setExporting({ p, label }),
      });
      const url = URL.createObjectURL(out.video);
      setResult({ url, size: out.video.size, saved: false });
      if (out.video.size > MAX_OUTPUT_BYTES) {
        toast.error("La vidéo dépasse 50 Mo : téléchargez-la, mais elle ne peut pas être gardée dans votre studio. Raccourcissez-la.");
        return;
      }
      setExporting({ p: 1, label: "Enregistrement dans votre studio…" });
      const supabase = createClient();
      const id = crypto.randomUUID();
      const path = `${props.organizationId}/${id}.mp4`;
      const thumbPath = `${props.organizationId}/thumbs/${id}.jpg`;
      const bucket = supabase.storage.from("videos");
      const [up, upThumb] = await Promise.all([
        bucket.upload(path, out.video, { contentType: "video/mp4", upsert: false }),
        bucket.upload(thumbPath, out.thumb, { contentType: "image/jpeg", upsert: false }),
      ]);
      if (up.error || upThumb.error) {
        await bucket.remove([path, thumbPath]).catch(() => {});
        toast.error("La vidéo est prête, mais son envoi a échoué : téléchargez-la ou réessayez.");
        return;
      }
      const res = await registerVideoExportAction({
        projectId: props.projectId,
        title,
        state,
        path,
        thumbPath,
        size: out.video.size,
        duration: out.duration,
        width: out.width,
        height: out.height,
      });
      if (!res.ok) {
        await bucket.remove([path, thumbPath]).catch(() => {});
        toast.error(res.error);
        return;
      }
      setDirty(false);
      setResult({ url, size: out.video.size, saved: true });
      toast.success("Vidéo créée et enregistrée dans votre studio.");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof VideoError ? e.message : "La création de la vidéo a échoué. Réessayez, ou essayez avec Chrome.");
      console.error(e);
    } finally {
      abortRef.current = null;
      setExporting(null);
    }
  }

  const blocked = support && !support.ok;
  const busy = !!exporting || transcribing || saving || importing;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1 space-y-1">
          <Label htmlFor="titre-video">Nom de la vidéo</Label>
          <Input
            id="titre-video"
            value={title}
            maxLength={120}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
          />
        </div>
        <Button variant="outline" onClick={() => save()} disabled={busy}>
          {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />} Enregistrer le projet
        </Button>
        <Button onClick={runExport} disabled={busy || !!blocked || state.clips.length === 0}>
          {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />} Créer la vidéo
        </Button>
      </div>

      {blocked && (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          {support.reason}
        </p>
      )}

      {exporting && (
        <div className="space-y-2 rounded-xl border bg-card p-4" data-testid="export-en-cours">
          <div className="flex items-center justify-between text-sm">
            <span>{exporting.label}</span>
            <span className="tabular-nums">{Math.round(exporting.p * 100)} %</span>
          </div>
          <Progress value={exporting.p * 100} />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Gardez cet onglet ouvert : la vidéo est fabriquée sur votre appareil.</p>
            <Button size="sm" variant="ghost" onClick={() => abortRef.current?.abort()}>
              Annuler
            </Button>
          </div>
        </div>
      )}

      {result && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-turquoise bg-turquoise-soft/40 p-4" data-testid="resultat-video">
          <p className="flex-1 text-sm">
            <strong>Votre vidéo est prête</strong> ({(result.size / 1024 / 1024).toFixed(1).replace(".", ",")} Mo)
            {result.saved ? " et enregistrée dans votre studio." : "."}
          </p>
          <Button asChild>
            <a href={result.url} download={`${title.trim() || "video"}.mp4`}>
              <Download aria-hidden /> Télécharger le MP4
            </a>
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <Preview state={state} files={files} logo={logo} />
          {props.output && !result && (
            <p className="text-sm text-muted-foreground">
              Dernière vidéo créée :{" "}
              <a className="font-medium text-turquoise-strong underline" href={props.output.url} target="_blank" rel="noreferrer">
                la regarder
              </a>
            </p>
          )}
        </div>

        <div className="space-y-4">
          <Section title={`Vos clips (${state.clips.length}/${MAX_CLIPS}) · ${formatTime(total)}`}>
            {state.clips.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Ajoutez une ou plusieurs vidéos (MP4, MOV ou WEBM). Elles restent sur votre appareil : seule la vidéo finale est
                enregistrée.
              </p>
            )}
            {total > MAX_TOTAL_SECONDS && (
              <p role="alert" className="text-sm text-destructive">
                La vidéo finale dépasse {MAX_TOTAL_SECONDS / 60} minutes : raccourcissez vos clips.
              </p>
            )}
            <ol className="space-y-3" data-testid="liste-clips">
              {state.clips.map((c, i) => (
                <ClipRow
                  key={c.id}
                  clip={c}
                  index={i}
                  count={state.clips.length}
                  missing={!files.has(c.id)}
                  onChange={(patch) => setClip(c.id, patch)}
                  onMove={(d) => moveClip(i, d)}
                  onRemove={() => removeClip(c.id)}
                  onRelink={(l) => relink(c, l)}
                />
              ))}
            </ol>
            <label
              className={cn(
                "flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-sm font-medium hover:bg-muted",
                (importing || blocked || state.clips.length >= MAX_CLIPS) && "pointer-events-none opacity-50",
              )}
            >
              {importing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FilePlus2 className="size-4" aria-hidden />}
              {importing ? "Analyse des vidéos…" : "Ajouter des vidéos"}
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/*"
                multiple
                className="sr-only"
                data-testid="import-videos"
                onChange={(e) => {
                  void addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </Section>

          <Section title="Format et transitions">
            <Choice
              label="Format"
              value={state.format}
              options={videoFormatKeys.map((k) => ({ value: k, label: videoFormats[k].label }))}
              onChange={(format) => update((s) => ({ ...s, format }))}
            />
            <Choice
              label="Cadrage"
              value={state.fit}
              options={[
                { value: "blur", label: "Image entière, fond flou" },
                { value: "cover", label: "Remplir le cadre" },
              ]}
              onChange={(fit) => update((s) => ({ ...s, fit }))}
            />
            <Choice
              label="Transition"
              value={state.transition}
              options={[
                { value: "fade", label: "Fondu entre les clips" },
                { value: "none", label: "Coupe franche" },
              ]}
              onChange={(transition) => update((s) => ({ ...s, transition }))}
            />
          </Section>

          <Section title="Titre d'ouverture">
            <div className="space-y-1">
              <Label htmlFor="titre-ouverture">Texte affiché au début (facultatif)</Label>
              <Input
                id="titre-ouverture"
                value={state.title.text}
                maxLength={120}
                placeholder="Ex. : Nouveauté de la semaine"
                onChange={(e) => update((s) => ({ ...s, title: { ...s.title, text: e.target.value } }))}
              />
            </div>
            <Range
              id="duree-titre"
              label="Durée d'affichage"
              value={state.title.duration}
              min={1}
              max={10}
              step={0.5}
              format={(v) => `${v.toString().replace(".", ",")} s`}
              onChange={(duration) => update((s) => ({ ...s, title: { ...s.title, duration } }))}
            />
            <Choice
              label="Position du titre"
              value={state.title.position}
              options={[
                { value: "top", label: "En haut" },
                { value: "center", label: "Au centre" },
                { value: "bottom", label: "En bas" },
              ]}
              onChange={(position) => update((s) => ({ ...s, title: { ...s.title, position } }))}
            />
            <Choice
              label="Fond du titre"
              value={state.title.background}
              options={[
                { value: "band", label: "Bandeau couleur de la marque" },
                { value: "none", label: "Sans fond" },
              ]}
              onChange={(background) =>
                update((s) => ({ ...s, title: { ...s.title, background, color: background === "none" ? "#ffffff" : s.title.color } }))
              }
            />
          </Section>

          <Section title="Logo">
            {props.brand.logoUrl ? (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={state.logo.enabled}
                    onChange={(e) => update((s) => ({ ...s, logo: { ...s.logo, enabled: e.target.checked } }))}
                    className="size-4 accent-turquoise-strong"
                  />
                  Afficher mon logo pendant toute la vidéo
                </label>
                <Choice
                  label="Position du logo"
                  value={state.logo.position}
                  options={[
                    { value: "top-left", label: "Haut gauche" },
                    { value: "top-right", label: "Haut droite" },
                    { value: "bottom-left", label: "Bas gauche" },
                    { value: "bottom-right", label: "Bas droite" },
                  ]}
                  onChange={(position) => update((s) => ({ ...s, logo: { ...s.logo, position } }))}
                />
                <Range
                  id="taille-logo"
                  label="Taille du logo"
                  value={state.logo.size}
                  min={8}
                  max={35}
                  format={(v) => `${v} %`}
                  onChange={(size) => update((s) => ({ ...s, logo: { ...s.logo, size } }))}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Ajoutez votre logo dans{" "}
                <Link href="/entreprise" className="font-medium text-turquoise-strong underline">
                  le profil de votre entreprise
                </Link>{" "}
                pour l&apos;afficher sur vos vidéos.
              </p>
            )}
          </Section>

          <Section title="Sous-titres">
            <p className="text-sm text-muted-foreground">
              85 % des vidéos sont regardées sans le son : les sous-titres retiennent l&apos;attention.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                onClick={transcribe}
                disabled={busy || !!blocked || state.clips.length === 0 || transcribeCost === null || balance < (transcribeCost ?? 0)}
              >
                {transcribing ? <Loader2 className="animate-spin" aria-hidden /> : <Captions aria-hidden />}
                {transcribing ? "Écoute de la vidéo…" : state.subtitles.cues.length ? "Refaire les sous-titres" : "Créer les sous-titres automatiquement"}
              </Button>
              {transcribeCost !== null ? (
                <span className="inline-flex items-center gap-1 text-sm" data-testid="cout-sous-titres">
                  <Coins className="size-4 text-turquoise-strong" aria-hidden />
                  {transcribeCost} crédit{transcribeCost > 1 ? "s" : ""} ({minutes} min) · Solde : {balance.toLocaleString("fr-FR")}
                  {balance < transcribeCost && <span className="text-destructive"> — crédits insuffisants</span>}
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">Service momentanément indisponible.</span>
              )}
            </div>
            {subtitlesStale && (
              <p role="status" className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                Le montage a changé depuis la création des sous-titres : vérifiez leur synchronisation ou refaites-les.
              </p>
            )}
            {state.subtitles.cues.length > 0 && (
              <SubtitlesPanel state={state} total={total} update={update} />
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Aperçu : lecture des clips d'origine dessinés avec la même fonction que l'export
// ---------------------------------------------------------------------------
function Preview({ state, files, logo }: { state: VideoState; files: Map<string, File>; logo: Logo }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = totalDuration(state);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const offsets = useMemo(() => clipOffsets(state.clips), [state.clips]);

  // Un élément <video> par fichier (adresse locale, rien n'est envoyé).
  useEffect(() => {
    const map = videos.current;
    for (const [id, file] of files) {
      if (map.has(id)) continue;
      const v = document.createElement("video");
      v.src = URL.createObjectURL(file);
      v.preload = "auto";
      v.playsInline = true;
      v.muted = true;
      map.set(id, v);
    }
    for (const [id, v] of map) {
      if (!files.has(id)) {
        URL.revokeObjectURL(v.src);
        map.delete(id);
      }
    }
  }, [files]);

  useEffect(
    () => () => {
      for (const v of videos.current.values()) URL.revokeObjectURL(v.src);
    },
    [],
  );

  const paint = useCallback(
    (t: number, source: HTMLVideoElement | null) => {
      const c = canvas.current;
      if (!c) return;
      const s = stateRef.current;
      const f = videoFormats[s.format];
      c.width = Math.round(f.w * PREVIEW_SCALE);
      c.height = Math.round(f.h * PREVIEW_SCALE);
      drawFrame(c.getContext("2d")!, s, t, source && source.readyState >= 2 ? source : null, logo, PREVIEW_SCALE);
    },
    [logo],
  );

  // Image fixe : on place la vidéo du clip au bon instant puis on dessine.
  useEffect(() => {
    if (playing) return;
    const t = Math.min(time, total);
    const at = locate(state, t);
    const clip = at ? state.clips[at.index] : null;
    const v = clip ? videos.current.get(clip.id) : null;
    if (!v) return paint(t, null);
    const draw = () => paint(t, v);
    if (Math.abs(v.currentTime - at!.sourceTime) < 0.02 && v.readyState >= 2) return draw();
    v.addEventListener("seeked", draw, { once: true });
    v.addEventListener("loadeddata", draw, { once: true });
    v.currentTime = at!.sourceTime;
    return () => {
      v.removeEventListener("seeked", draw);
      v.removeEventListener("loadeddata", draw);
    };
  }, [time, state, files, playing, paint, total]);

  // Lecture : on enchaîne les clips en respectant les découpes.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let index = locate(state, time)?.index ?? 0;
    let current: HTMLVideoElement | null = null;
    let stopped = false;

    const start = (i: number, from: number) => {
      current?.pause();
      const clip = state.clips[i];
      const v = clip ? videos.current.get(clip.id) : null;
      if (!clip || !v) return false;
      index = i;
      current = v;
      v.muted = clip.muted;
      v.currentTime = from;
      void v.play().catch(() => {});
      return true;
    };
    const at = locate(state, time);
    if (!at || !start(at.index, at.sourceTime)) {
      setPlaying(false);
      return;
    }
    const tick = () => {
      if (stopped || !current) return;
      const clip = state.clips[index]!;
      const t = offsets[index]! + Math.max(0, current.currentTime - clip.trimStart);
      if (current.currentTime >= clip.trimEnd - 0.02 || current.ended) {
        if (index + 1 < state.clips.length && start(index + 1, state.clips[index + 1]!.trimStart)) {
          raf = requestAnimationFrame(tick);
          return;
        }
        current.pause();
        setTime(0);
        setPlaying(false);
        return;
      }
      paint(t, current);
      setTime(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      current?.pause();
    };
    // La lecture redémarre seulement quand on appuie sur Lecture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const ratio = videoFormats[state.format];
  return (
    <div className="space-y-2">
      <div className="flex justify-center rounded-xl bg-muted p-3">
        <canvas
          ref={canvas}
          data-testid="apercu-video"
          aria-label="Aperçu de la vidéo"
          className="max-h-[60vh] max-w-full rounded-md bg-black shadow-md"
          style={{ aspectRatio: `${ratio.w} / ${ratio.h}` }}
        />
      </div>
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setPlaying((p) => !p)}
          disabled={state.clips.length === 0 || total <= 0}
          aria-label={playing ? "Pause" : "Lecture"}
        >
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        </Button>
        <input
          type="range"
          aria-label="Position dans la vidéo"
          min={0}
          max={Math.max(total, 0.1)}
          step={0.05}
          value={Math.min(time, total)}
          onChange={(e) => {
            setPlaying(false);
            setTime(Number(e.target.value));
          }}
          className="flex-1 accent-turquoise-strong"
        />
        <span className="w-24 text-right text-sm tabular-nums text-muted-foreground">
          {formatTime(Math.min(time, total))} / {formatTime(total)}
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Un clip : découpe, son, ordre
// ---------------------------------------------------------------------------
function ClipRow(props: {
  clip: Clip;
  index: number;
  count: number;
  missing: boolean;
  onChange: (patch: Partial<Clip>) => void;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
  onRelink: (l: FileList | null) => void;
}) {
  const { clip: c, index: i } = props;
  const label = `clip ${i + 1}`;
  return (
    <li className="space-y-2 rounded-lg border p-3" data-testid="clip">
      <div className="flex items-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white">
          {i + 1}
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-medium" title={c.name}>
          {c.name}
        </p>
        <span className="text-xs tabular-nums text-muted-foreground">{formatTime(clipLength(c))}</span>
        <Button size="icon" variant="ghost" className="size-7" disabled={i === 0} onClick={() => props.onMove(-1)} aria-label={`Monter le ${label}`}>
          <ArrowUp aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          disabled={i === props.count - 1}
          onClick={() => props.onMove(1)}
          aria-label={`Descendre le ${label}`}
        >
          <ArrowDown aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          disabled={!c.hasAudio}
          onClick={() => props.onChange({ muted: !c.muted })}
          aria-label={c.muted ? `Rétablir le son du ${label}` : `Couper le son du ${label}`}
          title={c.hasAudio ? (c.muted ? "Son coupé" : "Son actif") : "Pas de son"}
        >
          {c.muted || !c.hasAudio ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
        </Button>
        <Button size="icon" variant="ghost" className="size-7" onClick={props.onRemove} aria-label={`Retirer le ${label}`}>
          <Trash2 aria-hidden />
        </Button>
      </div>
      {props.missing && (
        <label className="flex cursor-pointer items-center gap-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <RefreshCw className="size-3.5" aria-hidden /> Fichier absent de cet appareil : cliquez pour sélectionner à nouveau « {c.name} ».
          <input type="file" accept="video/*" className="sr-only" onChange={(e) => props.onRelink(e.target.files)} />
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Range
          id={`debut-${c.id}`}
          label="Début"
          value={c.trimStart}
          min={0}
          max={c.duration}
          step={0.1}
          format={formatTime}
          onChange={(v) => props.onChange({ trimStart: round2(Math.min(v, c.trimEnd - MIN_CLIP_SECONDS)) })}
        />
        <Range
          id={`fin-${c.id}`}
          label="Fin"
          value={c.trimEnd}
          min={0}
          max={c.duration}
          step={0.1}
          format={formatTime}
          onChange={(v) => props.onChange({ trimEnd: round2(Math.max(v, c.trimStart + MIN_CLIP_SECONDS)) })}
        />
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Sous-titres : style et relecture
// ---------------------------------------------------------------------------
function SubtitlesPanel({
  state,
  total,
  update,
}: {
  state: VideoState;
  total: number;
  update: (fn: (s: VideoState) => VideoState) => void;
}) {
  const sub = state.subtitles;
  const setSub = (patch: Partial<VideoState["subtitles"]>) => update((s) => ({ ...s, subtitles: { ...s.subtitles, ...patch } }));
  const setCue = (i: number, patch: Partial<Cue>) =>
    setSub({ cues: sub.cues.map((c, k) => (k === i ? { ...c, ...patch } : c)) });

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={sub.enabled}
          onChange={(e) => setSub({ enabled: e.target.checked })}
          className="size-4 accent-turquoise-strong"
        />
        Afficher les sous-titres sur la vidéo
      </label>
      <Choice
        label="Style des sous-titres"
        value={sub.style}
        options={[
          { value: "classique", label: "Classique (contour)" },
          { value: "encadre", label: "Encadré couleur" },
          { value: "bandeau", label: "Bandeau" },
        ]}
        onChange={(style) => setSub({ style, color: style === "classique" ? "#ffffff" : sub.color })}
      />
      <Choice
        label="Position des sous-titres"
        value={sub.position}
        options={[
          { value: "bottom", label: "En bas" },
          { value: "center", label: "Au centre" },
        ]}
        onChange={(position) => setSub({ position })}
      />
      <details className="rounded-lg border" open>
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Relire et corriger ({sub.cues.length})</summary>
        <ol className="max-h-96 space-y-2 overflow-y-auto p-3" data-testid="liste-sous-titres">
          {sub.cues.map((c, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-2 w-24 shrink-0 text-xs tabular-nums text-muted-foreground">
                {formatTime(c.start)} → {formatTime(c.end)}
              </span>
              <Input
                aria-label={`Sous-titre ${i + 1}`}
                value={c.text}
                maxLength={200}
                onChange={(e) => setCue(i, { text: e.target.value })}
              />
              <Button
                size="icon"
                variant="ghost"
                className="size-8 shrink-0"
                aria-label={`Supprimer le sous-titre ${i + 1}`}
                onClick={() => setSub({ cues: sub.cues.filter((_, k) => k !== i) })}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ol>
        <div className="border-t p-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const last = sub.cues.at(-1);
              const start = Math.min(last ? last.end : 0, Math.max(0, total - 1));
              setSub({ cues: [...sub.cues, { start: round2(start), end: round2(Math.min(total, start + 2)), text: "" }] });
            }}
          >
            <Plus aria-hidden /> Ajouter un sous-titre
          </Button>
        </div>
      </details>
    </div>
  );
}
