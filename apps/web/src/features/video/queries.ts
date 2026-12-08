import "server-only";
import { createClient } from "@/lib/supabase/server";
import { brandColorsOf, type BrandColors } from "@/features/studio/edit-state";
import { defaultVideoState, videoStateSchema, type VideoState } from "./edit-state";

const thumbOf = (metadata: unknown) => {
  const t = (metadata as { thumb_path?: unknown } | null)?.thumb_path;
  return typeof t === "string" ? t : null;
};

export type VideoProjectItem = {
  id: string;
  title: string;
  format: string;
  updatedAt: string;
  clips: number;
  duration: number | null;
  thumbUrl: string | null;
  downloadUrl: string | null;
};

export async function getVideoLibrary(organizationId: string): Promise<VideoProjectItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("video_projects")
    .select(
      "id, title, aspect_ratio, updated_at, edit_state, output:media_assets!video_projects_output_asset_id_fkey (storage_path, metadata, duration_seconds)",
    )
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(100);
  const rows = data ?? [];
  const paths = rows.flatMap((r) => (r.output ? [r.output.storage_path, thumbOf(r.output.metadata)].filter((p): p is string => !!p) : []));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("videos").createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return rows.map((r) => {
    const clips = (r.edit_state as { clips?: unknown[] } | null)?.clips;
    const thumb = r.output ? thumbOf(r.output.metadata) : null;
    return {
      id: r.id,
      title: r.title,
      format: r.aspect_ratio,
      updatedAt: r.updated_at,
      clips: Array.isArray(clips) ? clips.length : 0,
      duration: r.output?.duration_seconds ?? null,
      thumbUrl: thumb ? (urls.get(thumb) ?? null) : null,
      downloadUrl: r.output ? (urls.get(r.output.storage_path) ?? null) : null,
    };
  });
}

export type VideoEditorData = {
  projectId: string;
  title: string;
  state: VideoState;
  output: { url: string; duration: number | null } | null;
  brand: { colors: BrandColors; logoUrl: string | null };
  transcribeCost: number | null;
  balance: number;
};

export async function getVideoEditorData(organizationId: string, projectId: string): Promise<VideoEditorData | null> {
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("video_projects")
    .select("id, title, edit_state, output:media_assets!video_projects_output_asset_id_fkey (storage_path, duration_seconds)")
    .eq("id", projectId)
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project) return null;

  const [{ data: brand }, { data: wallet }, { data: cost }] = await Promise.all([
    supabase.from("brand_profiles").select("colors, logo_path").eq("organization_id", organizationId).maybeSingle(),
    supabase.from("credit_wallets").select("balance").eq("organization_id", organizationId).maybeSingle(),
    supabase.from("credit_operation_costs").select("credits, is_active").eq("operation_key", "video.transcribe").maybeSingle(),
  ]);
  const colors = brandColorsOf(brand?.colors);
  const [logo, output] = await Promise.all([
    brand?.logo_path ? supabase.storage.from("brand").createSignedUrl(brand.logo_path, 3600) : Promise.resolve(null),
    project.output ? supabase.storage.from("videos").createSignedUrl(project.output.storage_path, 3600) : Promise.resolve(null),
  ]);
  const parsed = videoStateSchema.safeParse(project.edit_state);

  return {
    projectId: project.id,
    title: project.title,
    state: parsed.success ? parsed.data : defaultVideoState(colors),
    output: output?.data?.signedUrl ? { url: output.data.signedUrl, duration: project.output?.duration_seconds ?? null } : null,
    brand: { colors, logoUrl: logo?.data?.signedUrl ?? null },
    transcribeCost: cost?.is_active ? cost.credits : null,
    balance: wallet?.balance ?? 0,
  };
}
