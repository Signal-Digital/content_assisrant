import "server-only";
import { randomUUID } from "node:crypto";
import sharp, { type Sharp } from "sharp";
import type { createAdminClient } from "@/lib/supabase/admin";
import { PHOTO_MAX_SIDE, STORED_MAX_BYTES, THUMB_MAX_SIDE } from "./schemas";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Enregistre une image produite par l'IA dans la médiathèque de l'entreprise (stockage privé
 * « photos » + ligne media_assets marquée « générée par IA »). Utilisé par le Studio photo et
 * par l'image d'illustration des publications. En cas d'échec, les fichiers envoyés sont retirés.
 */
export async function storeAiImage(
  admin: Admin,
  args: {
    organizationId: string;
    userId: string;
    generationId: string;
    bytes: Uint8Array;
    operation: string;
    parentAssetId?: string | null;
    keepAlpha?: boolean;
  },
): Promise<{ assetId: string }> {
  const org = args.organizationId;
  const stored = await prepareOutput(Buffer.from(args.bytes), args.keepAlpha ?? false);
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
      created_by: args.userId,
      kind: "image",
      origin: "ai",
      ai_generated: true,
      generation_id: args.generationId,
      parent_asset_id: args.parentAssetId ?? null,
      storage_path: path,
      mime_type: stored.mime,
      size_bytes: stored.main.byteLength,
      width: stored.width,
      height: stored.height,
      metadata: { thumb_path: thumbPath, ai_operation: args.operation },
    })
    .select("id")
    .single();
  if (error || !asset) {
    await bucket.remove([path, thumbPath]);
    throw error ?? new Error("insertion impossible");
  }
  return { assetId: asset.id };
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
