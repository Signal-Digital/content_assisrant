import "server-only";
import { createClient } from "@/lib/supabase/server";
import { brandColorsOf, editStateSchema, type BrandColors, type EditState } from "./edit-state";

const thumbOf = (metadata: unknown, fallback: string) => {
  const t = (metadata as { thumb_path?: unknown } | null)?.thumb_path;
  return typeof t === "string" ? t : fallback;
};

/** URLs signées (1 h) pour un lot de chemins du stockage privé « photos ». */
async function signedUrls(paths: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (paths.length === 0) return map;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("photos").createSignedUrls(paths, 3600);
  for (const item of data ?? []) if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  return map;
}

export type PhotoItem = { id: string; filename: string | null; width: number | null; height: number | null; createdAt: string; thumbUrl: string | null };
export type VisualItem = {
  id: string;
  title: string;
  ratio: string;
  updatedAt: string;
  thumbUrl: string | null;
  downloadUrl: string | null;
};

export async function getStudioLibrary(organizationId: string): Promise<{ photos: PhotoItem[]; visuals: VisualItem[] }> {
  const supabase = await createClient();
  const [photos, projects] = await Promise.all([
    supabase
      .from("media_assets")
      .select("id, original_filename, width, height, created_at, storage_path, metadata")
      .eq("organization_id", organizationId)
      .eq("origin", "upload")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("photo_projects")
      .select("id, title, aspect_ratio, updated_at, output:media_assets!photo_projects_output_asset_id_fkey (storage_path, metadata)")
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(200),
  ]);

  const photoRows = photos.data ?? [];
  const projectRows = projects.data ?? [];
  const urls = await signedUrls([
    ...photoRows.map((p) => thumbOf(p.metadata, p.storage_path)),
    ...projectRows.flatMap((p) => (p.output ? [thumbOf(p.output.metadata, p.output.storage_path), p.output.storage_path] : [])),
  ]);

  return {
    photos: photoRows.map((p) => ({
      id: p.id,
      filename: p.original_filename,
      width: p.width,
      height: p.height,
      createdAt: p.created_at,
      thumbUrl: urls.get(thumbOf(p.metadata, p.storage_path)) ?? null,
    })),
    visuals: projectRows.map((p) => ({
      id: p.id,
      title: p.title,
      ratio: p.aspect_ratio,
      updatedAt: p.updated_at,
      thumbUrl: p.output ? (urls.get(thumbOf(p.output.metadata, p.output.storage_path)) ?? null) : null,
      downloadUrl: p.output ? (urls.get(p.output.storage_path) ?? null) : null,
    })),
  };
}

export type EditorData = {
  projectId: string | null;
  sourceId: string;
  sourceUrl: string;
  title: string;
  initialState: EditState | null;
  brand: { colors: BrandColors; logoUrl: string | null; name: string | null };
};

/** Données de l'éditeur : photo d'origine, projet éventuel, couleurs et logo de la marque. */
export async function getEditorData(
  organizationId: string,
  ref: { photoId?: string; projectId?: string },
): Promise<EditorData | null> {
  const supabase = await createClient();
  let sourceId = ref.photoId ?? null;
  let project: { id: string; title: string; edit_state: unknown } | null = null;

  if (ref.projectId) {
    const { data } = await supabase
      .from("photo_projects")
      .select("id, title, edit_state, source_asset_id")
      .eq("id", ref.projectId)
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!data) return null;
    project = data;
    sourceId = data.source_asset_id;
  }
  if (!sourceId) return null;

  let sourceQuery = supabase
    .from("media_assets")
    .select("id, storage_path, original_filename")
    .eq("id", sourceId)
    .eq("organization_id", organizationId);
  // Un visuel existant reste modifiable même si sa photo d'origine a été retirée de la galerie.
  if (!project) sourceQuery = sourceQuery.is("deleted_at", null);
  const [{ data: source }, { data: brand }] = await Promise.all([
    sourceQuery.maybeSingle(),
    supabase.from("brand_profiles").select("business_name, colors, logo_path").eq("organization_id", organizationId).maybeSingle(),
  ]);
  if (!source) return null;

  const [{ data: sourceUrl }, logo] = await Promise.all([
    supabase.storage.from("photos").createSignedUrl(source.storage_path, 3600),
    brand?.logo_path ? supabase.storage.from("brand").createSignedUrl(brand.logo_path, 3600) : Promise.resolve(null),
  ]);
  if (!sourceUrl?.signedUrl) return null;

  const parsedState = project ? editStateSchema.safeParse(project.edit_state) : null;
  return {
    projectId: project?.id ?? null,
    sourceId: source.id,
    sourceUrl: sourceUrl.signedUrl,
    title: project?.title ?? (source.original_filename?.replace(/\.[^.]+$/, "").slice(0, 120) || "Visuel"),
    initialState: parsedState?.success ? parsedState.data : null,
    brand: {
      colors: brandColorsOf(brand?.colors),
      logoUrl: logo?.data?.signedUrl ?? null,
      name: brand?.business_name ?? null,
    },
  };
}
