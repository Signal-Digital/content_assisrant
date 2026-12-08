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
      .in("operation_key", ["ideas.generate", "post.generate"]),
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
