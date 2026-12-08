"use client";

import { createClient } from "@/lib/supabase/client";
import { fitWithin } from "./image-ops";
import { canvasToBlob } from "./render";
import { IMPORT_MAX_BYTES, PHOTO_MAX_SIDE, STORED_MAX_BYTES, THUMB_MAX_SIDE } from "./schemas";

export class FileError extends Error {}

const ACCEPTED = /^image\/(jpeg|png|webp|heic|heif)$/;
const isHeicName = (name: string) => /\.(heic|heif)$/i.test(name);

/**
 * Prépare une photo dans le navigateur : conversion HEIC (iPhone), orientation corrigée,
 * réduction à 4 096 px maximum et ré-encodage, ce qui supprime les métadonnées (position GPS…).
 */
export async function preparePhoto(file: File): Promise<{ full: Blob; thumb: Blob; width: number; height: number; mime: "image/jpeg" | "image/png" }> {
  const heic = isHeicName(file.name) || /hei[cf]/.test(file.type);
  if (!heic && !ACCEPTED.test(file.type)) throw new FileError(`« ${file.name} » n'est pas une photo prise en charge (JPEG, PNG, WEBP ou HEIC).`);
  if (file.size > IMPORT_MAX_BYTES) throw new FileError(`« ${file.name} » est trop lourde (40 Mo maximum).`);

  let bitmap: ImageBitmap;
  try {
    if (heic) {
      const { heicTo } = await import("heic-to/next");
      bitmap = await heicTo({ blob: file, type: "bitmap" });
    } else {
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    }
  } catch {
    throw new FileError(`« ${file.name} » n'a pas pu être lue. Essayez de l'exporter en JPEG.`);
  }

  // PNG conservé (transparence possible, ex. produit détouré) ; le reste en JPEG.
  const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
  const full = await drawTo(bitmap, PHOTO_MAX_SIDE, mime);
  const thumb = await drawTo(bitmap, THUMB_MAX_SIDE, "image/jpeg");
  const size = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_SIDE);
  bitmap.close();
  if (full.size > STORED_MAX_BYTES) throw new FileError(`« ${file.name} » reste trop lourde après compression.`);
  return { full, thumb, width: size.w, height: size.h, mime };
}

async function drawTo(src: CanvasImageSource & { width: number; height: number }, max: number, type: string): Promise<Blob> {
  const { w, h } = fitWithin(src.width, src.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (type === "image/jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(src, 0, 0, w, h);
  return canvasToBlob(canvas, type, 0.9);
}

/** Réduit un canvas en vignette JPEG. */
export function thumbnailOf(canvas: HTMLCanvasElement): Promise<Blob> {
  return drawTo(canvas, THUMB_MAX_SIDE, "image/jpeg");
}

/**
 * Dépose le fichier et sa vignette dans le stockage privé, sous {entreprise}/.
 * Renvoie les chemins et une fonction d'annulation (si l'enregistrement échoue ensuite).
 */
export async function uploadPair(organizationId: string, full: Blob, thumb: Blob, mime: string) {
  const supabase = createClient();
  const id = crypto.randomUUID();
  const ext = mime === "image/png" ? "png" : "jpg";
  const path = `${organizationId}/${id}.${ext}`;
  const thumbPath = `${organizationId}/thumbs/${id}.jpg`;
  const bucket = supabase.storage.from("photos");
  const opts = { upsert: false, cacheControl: "3600" };
  const [a, b] = await Promise.all([
    bucket.upload(path, full, { ...opts, contentType: mime }),
    bucket.upload(thumbPath, thumb, { ...opts, contentType: "image/jpeg" }),
  ]);
  const undo = async () => {
    await bucket.remove([path, thumbPath]);
  };
  if (a.error || b.error) {
    await undo();
    throw new FileError("L'envoi a échoué. Vérifiez votre connexion et réessayez.");
  }
  return { path, thumbPath, undo };
}
