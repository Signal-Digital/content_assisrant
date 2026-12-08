"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import sharp, { type Sharp } from "sharp";
import { IMAGE_PROMPT_VERSION, type ImageInput, type ImageRequest, type ImageResult } from "@content-assistant/ai";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { runGeneration, type ImageGenerated } from "@/features/generator/orchestrate";
import { AI_INPUT_MAX_SIDE, UPSCALE_MAX_SOURCE_SIDE, aiPhotoSchema, type AiPhotoInput } from "./ai-schemas";
import { PHOTO_MAX_SIDE, STORED_MAX_BYTES, THUMB_MAX_SIDE } from "./schemas";

export type AiPhotoResult = { ok: true; assetId: string } | { ok: false; error: string; code?: string };

const MSG = {
  invalid: "Demande invalide. Vérifiez les champs et réessayez.",
  notFound: "Photo introuvable. Elle a peut-être été supprimée.",
  alreadyLarge: `Cette photo est déjà en haute résolution (plus de ${UPSCALE_MAX_SOURCE_SIDE} pixels de côté) : l'amélioration n'apporterait rien. Aucun crédit n'a été débité.`,
  unreadable: "Cette photo n'a pas pu être lue. Aucun crédit n'a été débité.",
};

/**
 * Outils IA du Studio photo (détourage, résolution, retouche, création).
 * Le navigateur n'envoie que l'identifiant de la photo et la consigne : le serveur relit le fichier
 * dans le stockage privé, appelle le fournisseur, puis enregistre le résultat comme nouvelle image
 * marquée « générée par IA ». L'original n'est jamais modifié.
 */
export async function runAiPhotoAction(input: AiPhotoInput): Promise<AiPhotoResult> {
  const user = await requireUser();
  const parsed = aiPhotoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? MSG.invalid };
  const req = parsed.data;
  const org = user.organization.id;
  const log = logger.child({ orgId: org, userId: user.id, operation: req.operation });

  // Photo source : lue avec les droits de l'utilisateur (impossible d'atteindre une autre entreprise).
  let source: { id: string; image: ImageInput } | null = null;
  if (req.operation !== "image.generate") {
    const supabase = await createClient();
    const { data: asset } = await supabase
      .from("media_assets")
      .select("id, storage_path, mime_type, width, height")
      .eq("id", req.sourceId)
      .eq("organization_id", org)
      .eq("kind", "image")
      .is("deleted_at", null)
      .maybeSingle();
    if (!asset) return { ok: false, error: MSG.notFound };
    if (req.operation === "image.upscale" && Math.max(asset.width ?? 0, asset.height ?? 0) > UPSCALE_MAX_SOURCE_SIDE)
      return { ok: false, error: MSG.alreadyLarge, code: "already_large" };

    const { data: blob, error } = await supabase.storage.from("photos").download(asset.storage_path);
    if (error || !blob) {
      log.error({ err: error }, "studio.ai_source_download_failed");
      return { ok: false, error: MSG.notFound };
    }
    try {
      source = { id: asset.id, image: await prepareInput(Buffer.from(await blob.arrayBuffer()), asset.mime_type) };
    } catch (err) {
      log.warn({ err }, "studio.ai_source_unreadable");
      return { ok: false, error: MSG.unreadable };
    }
  }

  const request: ImageRequest =
    req.operation === "image.generate"
      ? { operation: req.operation, description: req.description, aspectRatio: req.aspectRatio }
      : req.operation === "image.edit"
        ? { operation: req.operation, image: source!.image, instruction: req.instruction, aspectRatio: req.aspectRatio }
        : { operation: req.operation, image: source!.image };

  const outcome = await runGeneration<ImageResult, { assetId: string }>({
    user,
    operationKey: req.operation,
    idempotencyKey: req.key,
    requireBrand: false,
    request: {
      operation: req.operation,
      sourceId: source?.id ?? null,
      instruction: "instruction" in req ? req.instruction : "description" in req ? req.description : null,
      aspectRatio: "aspectRatio" in req ? req.aspectRatio : null,
    },
    generate: async ({ image, settings }): Promise<ImageGenerated<ImageResult>> => {
      const result = await image().run(request, settings.model);
      return { data: result, provider: result.provider, promptVersion: IMAGE_PROMPT_VERSION, model: result.model, images: 1 };
    },
    persist: async (admin, generationId, result) => {
      const keepAlpha = req.operation === "image.remove_background";
      const stored = await prepareOutput(Buffer.from(result.bytes), keepAlpha);
      const id = randomUUID();
      const path = `${org}/${id}.${stored.ext}`;
      const thumbPath = `${org}/thumbs/${id}.${stored.ext}`;
      const bucket = admin.storage.from("photos");
      const up = await bucket.upload(path, stored.main, { contentType: stored.mime, upsert: false });
      if (up.error) throw up.error;
      const upThumb = await bucket.upload(thumbPath, stored.thumb, { contentType: stored.mime, upsert: false });
      if (upThumb.error) {
        await bucket.remove([path]);
        throw upThumb.error;
      }
      const { data: asset, error } = await admin
        .from("media_assets")
        .insert({
          organization_id: org,
          created_by: user.id,
          kind: "image",
          origin: "ai",
          ai_generated: true,
          generation_id: generationId,
          parent_asset_id: source?.id ?? null,
          storage_path: path,
          mime_type: stored.mime,
          size_bytes: stored.main.byteLength,
          width: stored.width,
          height: stored.height,
          metadata: { thumb_path: thumbPath, ai_operation: req.operation },
        })
        .select("id")
        .single();
      if (error || !asset) {
        await bucket.remove([path, thumbPath]);
        throw error ?? new Error("insertion impossible");
      }
      return { assetId: asset.id };
    },
  });

  if (!outcome.ok) return { ok: false, error: outcome.message, code: outcome.code };
  revalidatePath("/studio-photo");
  revalidatePath("/tableau-de-bord");
  return { ok: true, assetId: outcome.result.assetId };
}

/** Réduit l'image envoyée au fournisseur (plus rapide, aucune donnée EXIF transmise). */
async function prepareInput(bytes: Buffer, mime: string): Promise<ImageInput> {
  const png = mime === "image/png";
  const pipeline = sharp(bytes).rotate().resize(AI_INPUT_MAX_SIDE, AI_INPUT_MAX_SIDE, { fit: "inside", withoutEnlargement: true });
  const out = png ? await pipeline.png().toBuffer() : await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  return { bytes: new Uint8Array(out), mime: png ? "image/png" : "image/jpeg" };
}

/**
 * Normalise l'image produite : 4096 px au plus, métadonnées retirées, miniature de 480 px.
 * Le détourage garde la transparence (PNG) ; le reste est enregistré en JPEG.
 */
async function prepareOutput(bytes: Buffer, keepAlpha: boolean) {
  const base = sharp(bytes).rotate().resize(PHOTO_MAX_SIDE, PHOTO_MAX_SIDE, { fit: "inside", withoutEnlargement: true });
  const encode = (s: Sharp, quality: number) =>
    keepAlpha ? s.png({ compressionLevel: 9 }) : s.flatten({ background: "#ffffff" }).jpeg({ quality, mozjpeg: true });

  let quality = 90;
  let main = await encode(base.clone(), quality).toBuffer({ resolveWithObject: true });
  while (main.data.byteLength > STORED_MAX_BYTES && quality > 50) {
    quality -= 15;
    main = await encode(base.clone(), quality).toBuffer({ resolveWithObject: true });
  }
  if (main.data.byteLength > STORED_MAX_BYTES) throw new Error("image produite trop lourde");

  const thumb = await encode(
    sharp(main.data).resize(THUMB_MAX_SIDE, THUMB_MAX_SIDE, { fit: "inside", withoutEnlargement: true }),
    80,
  ).toBuffer();

  return {
    main: main.data,
    thumb,
    width: main.info.width,
    height: main.info.height,
    mime: keepAlpha ? ("image/png" as const) : ("image/jpeg" as const),
    ext: keepAlpha ? "png" : "jpg",
  };
}
