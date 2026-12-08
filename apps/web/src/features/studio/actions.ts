"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { isValidPhotoPath, registerPhotoSchema, saveVisualSchema } from "./schemas";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const INVALID = "Fichier invalide. Veuillez réessayer.";
const FAILED = "L'enregistrement a échoué. Veuillez réessayer.";

/** Enregistre une photo importée (le fichier a déjà été déposé dans le stockage par le navigateur). */
export async function registerPhotoAction(input: z.input<typeof registerPhotoSchema>): Promise<Result<{ id: string }>> {
  const user = await requireUser();
  const parsed = registerPhotoSchema.safeParse(input);
  const org = user.organization.id;
  if (!parsed.success || !isValidPhotoPath(parsed.data.path, org) || !isValidPhotoPath(parsed.data.thumbPath, org))
    return { ok: false, error: INVALID };
  const f = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("media_assets")
    .insert({
      organization_id: org,
      origin: "upload",
      storage_path: f.path,
      original_filename: f.filename.slice(0, 255),
      mime_type: f.mime,
      size_bytes: f.size,
      width: f.width,
      height: f.height,
      metadata: { thumb_path: f.thumbPath },
    })
    .select("id")
    .single();
  if (error || !data) {
    logger.error({ err: error, orgId: org }, "studio.register_photo_failed");
    return { ok: false, error: FAILED };
  }
  revalidatePath("/studio-photo");
  return { ok: true, data: { id: data.id } };
}

/** Enregistre un visuel exporté et l'état d'édition qui permet de le reprendre. */
export async function saveVisualAction(input: z.input<typeof saveVisualSchema>): Promise<Result<{ projectId: string }>> {
  const user = await requireUser();
  const parsed = saveVisualSchema.safeParse(input);
  const org = user.organization.id;
  if (!parsed.success || !isValidPhotoPath(parsed.data.path, org) || !isValidPhotoPath(parsed.data.thumbPath, org))
    return { ok: false, error: INVALID };
  const f = parsed.data;
  const supabase = await createClient();

  const { data: output, error: outputError } = await supabase
    .from("media_assets")
    .insert({
      organization_id: org,
      origin: "edit",
      storage_path: f.path,
      mime_type: f.mime,
      size_bytes: f.size,
      width: f.width,
      height: f.height,
      parent_asset_id: f.sourceId,
      metadata: { thumb_path: f.thumbPath },
    })
    .select("id")
    .single();
  if (outputError || !output) {
    logger.error({ err: outputError, orgId: org }, "studio.save_output_failed");
    return { ok: false, error: FAILED };
  }

  const project = {
    output_asset_id: output.id,
    title: f.title,
    aspect_ratio: f.editState.ratio,
    template_key: f.editState.template,
    edit_state: f.editState,
  };

  if (f.projectId) {
    const { data: previous } = await supabase
      .from("photo_projects")
      .select("output_asset_id")
      .eq("id", f.projectId)
      .eq("organization_id", org)
      .maybeSingle();
    const { data, error } = await supabase
      .from("photo_projects")
      .update(project)
      .eq("id", f.projectId)
      .eq("organization_id", org)
      .select("id");
    if (error || !data?.length) {
      logger.error({ err: error, projectId: f.projectId }, "studio.update_project_failed");
      return { ok: false, error: FAILED };
    }
    // L'ancien rendu est remplacé (corbeille) ; la photo d'origine n'est jamais touchée.
    if (previous?.output_asset_id && previous.output_asset_id !== output.id) {
      await supabase.from("media_assets").update({ deleted_at: new Date().toISOString() }).eq("id", previous.output_asset_id);
    }
    revalidatePath("/studio-photo");
    return { ok: true, data: { projectId: f.projectId } };
  }

  const { data, error } = await supabase
    .from("photo_projects")
    .insert({ organization_id: org, source_asset_id: f.sourceId, ...project })
    .select("id")
    .single();
  if (error || !data) {
    logger.error({ err: error, orgId: org }, "studio.create_project_failed");
    return { ok: false, error: FAILED };
  }
  revalidatePath("/studio-photo");
  revalidatePath("/tableau-de-bord");
  return { ok: true, data: { projectId: data.id } };
}

const idSchema = z.uuid();

/** Met une photo importée à la corbeille. */
export async function trashPhotoAction(id: string): Promise<Result> {
  const user = await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("media_assets")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", user.organization.id)
    .eq("origin", "upload")
    .select("id");
  if (error || !data?.length) return { ok: false, error: FAILED };
  revalidatePath("/studio-photo");
  return { ok: true, data: undefined };
}

/** Met un visuel (et son rendu) à la corbeille. */
export async function trashVisualAction(id: string): Promise<Result> {
  const user = await requireUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("photo_projects")
    .update({ deleted_at: now })
    .eq("id", id)
    .eq("organization_id", user.organization.id)
    .select("output_asset_id");
  if (error || !data?.length) return { ok: false, error: FAILED };
  if (data[0]!.output_asset_id) await supabase.from("media_assets").update({ deleted_at: now }).eq("id", data[0]!.output_asset_id);
  revalidatePath("/studio-photo");
  return { ok: true, data: undefined };
}
