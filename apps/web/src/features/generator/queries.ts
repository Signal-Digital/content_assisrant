import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];
export type Idea = Tables["content_ideas"]["Row"];
export type Post = Tables["posts"]["Row"];

/** Solde, coût des opérations et état du profil : affichés à côté des formulaires. */
export async function getGeneratorContext(organizationId: string) {
  const supabase = await createClient();
  const [wallet, costs, brand] = await Promise.all([
    supabase.from("credit_wallets").select("balance").eq("organization_id", organizationId).maybeSingle(),
    supabase
      .from("credit_operation_costs")
      .select("operation_key, credits, is_active")
      .in("operation_key", ["ideas.generate", "post.generate", "image.generate", "plan.generate"]),
    supabase
      .from("brand_profiles")
      .select("business_name, sector, description, social_networks")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);
  const cost = (key: string) => {
    const row = costs.data?.find((c) => c.operation_key === key);
    return row?.is_active ? row.credits : null;
  };
  return {
    balance: wallet.data?.balance ?? 0,
    ideasCost: cost("ideas.generate"),
    postCost: cost("post.generate"),
    imageCost: cost("image.generate"),
    planCost: cost("plan.generate"),
    profileReady: !!brand.data?.business_name && !!(brand.data.sector || brand.data.description),
    networks: brand.data?.social_networks ?? [],
  };
}

export type IdeaFilter = "actives" | "favorites" | "archivees";

export async function getIdeas(organizationId: string, filter: IdeaFilter): Promise<Idea[]> {
  const supabase = await createClient();
  let q = supabase
    .from("content_ideas")
    .select("*")
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  if (filter === "archivees") q = q.eq("status", "archived");
  else q = q.neq("status", "archived");
  if (filter === "favorites") q = q.eq("is_favorite", true);
  const { data } = await q;
  return data ?? [];
}

export async function getIdea(organizationId: string, id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("content_ideas")
    .select("id, title, description, platform, format, objective, hook")
    .eq("organization_id", organizationId)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  return data;
}

export type PostFilters = { statut?: string; reseau?: string; q?: string };

export async function getPosts(organizationId: string, f: PostFilters) {
  const supabase = await createClient();
  let q = supabase
    .from("posts")
    .select("id, title, platform, format, status, hook, updated_at")
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (f.statut === "draft" || f.statut === "final") q = q.eq("status", f.statut);
  if (f.reseau === "instagram" || f.reseau === "tiktok" || f.reseau === "linkedin") q = q.eq("platform", f.reseau);
  const search = f.q?.trim().slice(0, 100).replace(/[^\p{L}\p{N}\s'-]/gu, " ").trim();
  if (search) q = q.or(`title.ilike.%${search}%,body.ilike.%${search}%`);
  const { data } = await q;
  return data ?? [];
}

export async function getPost(organizationId: string, id: string): Promise<Post | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("posts")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  return data;
}

/** Image d'illustration d'une publication : URL signée (1 h), si elle existe encore. */
export async function getPostImage(organizationId: string, assetId: string | null) {
  if (!assetId) return null;
  const supabase = await createClient();
  const { data: asset } = await supabase
    .from("media_assets")
    .select("id, storage_path, width, height")
    .eq("id", assetId)
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!asset) return null;
  const [view, download] = await Promise.all([
    supabase.storage.from("photos").createSignedUrl(asset.storage_path, 3600),
    supabase.storage.from("photos").createSignedUrl(asset.storage_path, 3600, { download: "image-brio.jpg" }),
  ]);
  if (!view.data?.signedUrl) return null;
  return {
    id: asset.id,
    url: view.data.signedUrl,
    downloadUrl: download.data?.signedUrl ?? view.data.signedUrl,
    width: asset.width,
    height: asset.height,
  };
}

/** Coût et solde pour l'image d'illustration (affichés sur la page de la publication). */
export async function getImageCostContext(organizationId: string) {
  const supabase = await createClient();
  const [wallet, op] = await Promise.all([
    supabase.from("credit_wallets").select("balance").eq("organization_id", organizationId).maybeSingle(),
    supabase.from("credit_operation_costs").select("credits, is_active").eq("operation_key", "image.generate").maybeSingle(),
  ]);
  return { balance: wallet.data?.balance ?? 0, cost: op.data?.is_active ? op.data.credits : null };
}
