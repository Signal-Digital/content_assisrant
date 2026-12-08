"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SPEECH_PROMPT_VERSION, wordsToCues, type Cue } from "@content-assistant/ai";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import type { Json } from "@/lib/supabase/database.types";
import { runGeneration, type MinutesGenerated } from "@/features/generator/orchestrate";
import { brandColorsOf } from "@/features/studio/edit-state";
import { defaultVideoState } from "./edit-state";
import {
  MAX_TRANSCRIPTION_AUDIO_BYTES,
  isValidVideoPath,
  registerExportSchema,
  saveProjectSchema,
  transcribeSchema,
} from "./schemas";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const INVALID = "Données invalides. Veuillez réessayer.";
const FAILED = "L'enregistrement a échoué. Veuillez réessayer.";
const asJson = (v: unknown) => v as { [key: string]: Json };

/** Crée un projet vide aux couleurs de la marque, puis ouvre l'éditeur. */
export async function createVideoProjectAction(): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: brand } = await supabase
    .from("brand_profiles")
    .select("colors")
    .eq("organization_id", user.organization.id)
    .maybeSingle();
  const { data, error } = await supabase
    .from("video_projects")
    .insert({
      organization_id: user.organization.id,
      title: "Nouvelle vidéo",
      aspect_ratio: "9:16",
      edit_state: asJson(defaultVideoState(brandColorsOf(brand?.colors))),
    })
    .select("id")
    .single();
  if (error || !data) {
    logger.error({ err: error, orgId: user.organization.id }, "video.create_project_failed");
    redirect("/studio-video?erreur=creation");
  }
  redirect(`/studio-video/${data.id}`);
}

/** Enregistre le montage (le fichier final n'est pas recréé). */
export async function saveVideoProjectAction(input: z.input<typeof saveProjectSchema>): Promise<Result> {
  const user = await requireUser();
  const parsed = saveProjectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const f = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("video_projects")
    .update({ title: f.title, aspect_ratio: f.state.format, edit_state: asJson(f.state) })
    .eq("id", f.projectId)
    .eq("organization_id", user.organization.id)
    .is("deleted_at", null)
    .select("id");
  if (error || !data?.length) {
    logger.error({ err: error, projectId: f.projectId }, "video.save_project_failed");
    return { ok: false, error: FAILED };
  }
  revalidatePath("/studio-video");
  return { ok: true, data: undefined };
}

/** Enregistre la vidéo exportée (déjà déposée dans le stockage par le navigateur). */
export async function registerVideoExportAction(input: z.input<typeof registerExportSchema>): Promise<Result<{ assetId: string }>> {
  const user = await requireUser();
  const org = user.organization.id;
  const parsed = registerExportSchema.safeParse(input);
  if (!parsed.success || !isValidVideoPath(parsed.data.path, org, "video") || !isValidVideoPath(parsed.data.thumbPath, org, "thumb"))
    return { ok: false, error: INVALID };
  const f = parsed.data;
  const supabase = await createClient();

  const { data: project } = await supabase
    .from("video_projects")
    .select("id, output_asset_id")
    .eq("id", f.projectId)
    .eq("organization_id", org)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project) return { ok: false, error: "Projet introuvable." };

  const { data: asset, error } = await supabase
    .from("media_assets")
    .insert({
      organization_id: org,
      kind: "video",
      origin: "edit",
      bucket: "videos",
      storage_path: f.path,
      original_filename: `${f.title.slice(0, 200)}.mp4`,
      mime_type: "video/mp4",
      size_bytes: f.size,
      width: f.width,
      height: f.height,
      duration_seconds: Math.round(f.duration * 1000) / 1000,
      metadata: { thumb_path: f.thumbPath },
    })
    .select("id")
    .single();
  if (error || !asset) {
    logger.error({ err: error, orgId: org }, "video.register_export_failed");
    return { ok: false, error: FAILED };
  }

  const { error: updateError } = await supabase
    .from("video_projects")
    .update({ output_asset_id: asset.id, title: f.title, aspect_ratio: f.state.format, edit_state: asJson(f.state) })
    .eq("id", f.projectId)
    .eq("organization_id", org);
  if (updateError) {
    logger.error({ err: updateError, projectId: f.projectId }, "video.link_export_failed");
    return { ok: false, error: FAILED };
  }
  // L'ancien rendu est remplacé (corbeille).
  if (project.output_asset_id && project.output_asset_id !== asset.id) {
    await supabase.from("media_assets").update({ deleted_at: new Date().toISOString() }).eq("id", project.output_asset_id);
  }
  revalidatePath("/studio-video");
  revalidatePath("/tableau-de-bord");
  return { ok: true, data: { assetId: asset.id } };
}

/** Met un projet vidéo (et sa vidéo finale) à la corbeille. */
export async function trashVideoProjectAction(id: string): Promise<Result> {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("video_projects")
    .update({ deleted_at: now })
    .eq("id", id)
    .eq("organization_id", user.organization.id)
    .is("deleted_at", null)
    .select("output_asset_id");
  if (error || !data?.length) return { ok: false, error: "La suppression a échoué." };
  if (data[0]!.output_asset_id) await supabase.from("media_assets").update({ deleted_at: now }).eq("id", data[0]!.output_asset_id);
  revalidatePath("/studio-video");
  return { ok: true, data: undefined };
}

export type TranscribeResult =
  | { ok: true; cues: Cue[]; basedOn: string }
  | { ok: false; error: string };

/**
 * Sous-titres automatiques : le navigateur envoie la bande-son finale (AAC mono, compressée),
 * jamais la vidéo. Facturé à la minute commencée, débité seulement en cas de succès.
 */
export async function transcribeVideoAction(form: FormData): Promise<TranscribeResult> {
  const user = await requireUser();
  const parsed = transcribeSchema.safeParse({
    projectId: form.get("projectId"),
    key: form.get("key"),
    duration: form.get("duration"),
  });
  const audio = form.get("audio");
  const signature = String(form.get("signature") ?? "").slice(0, 2000);
  if (!parsed.success || !(audio instanceof File) || audio.size === 0) return { ok: false, error: INVALID };
  if (audio.size > MAX_TRANSCRIPTION_AUDIO_BYTES) return { ok: false, error: "La bande-son est trop longue (3 minutes maximum)." };
  if (audio.type !== "audio/mp4") return { ok: false, error: INVALID };
  const f = parsed.data;

  const supabase = await createClient();
  const { data: project } = await supabase
    .from("video_projects")
    .select("id")
    .eq("id", f.projectId)
    .eq("organization_id", user.organization.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project) return { ok: false, error: "Projet introuvable." };

  const bytes = new Uint8Array(await audio.arrayBuffer());
  const outcome = await runGeneration<Cue[], { cues: Cue[]; signature: string }>({
    user,
    operationKey: "video.transcribe",
    idempotencyKey: f.key,
    requireBrand: false,
    quantity: Math.ceil(f.duration / 60),
    request: { projectId: f.projectId, durationSeconds: f.duration, audioBytes: audio.size },
    generate: async ({ speech, settings, modelParams }): Promise<MinutesGenerated<Cue[]>> => {
      const languageCode = typeof modelParams.language_code === "string" ? modelParams.language_code : undefined;
      const t = await speech().transcribe({ bytes, mime: "audio/mp4" }, settings.model, {
        languageCode,
        durationSeconds: f.duration,
      });
      const cues = wordsToCues(t.words).filter((c) => c.start < f.duration + 0.5);
      return { data: cues, provider: t.provider, promptVersion: SPEECH_PROMPT_VERSION, model: t.model, minutes: f.duration / 60 };
    },
    persist: async (_admin, _id, cues) => ({ cues, signature }),
  });
  if (!outcome.ok) return { ok: false, error: outcome.message };
  revalidatePath(`/studio-video/${f.projectId}`);
  return { ok: true, cues: outcome.result.cues, basedOn: outcome.result.signature };
}
