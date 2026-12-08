import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type BrandProfile = Database["public"]["Tables"]["brand_profiles"]["Row"];

export async function getBrandProfile(organizationId: string): Promise<BrandProfile | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("brand_profiles").select("*").eq("organization_id", organizationId).maybeSingle();
  return data;
}

/** URL signée temporaire (1 h) pour afficher le logo stocké dans le bucket privé. */
export async function getLogoUrl(logoPath: string | null): Promise<string | null> {
  if (!logoPath) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("brand").createSignedUrl(logoPath, 3600);
  return data?.signedUrl ?? null;
}

/** Taux de complétion du profil (affiché sur le tableau de bord). */
export function brandCompletion(p: BrandProfile | null): number {
  if (!p) return 0;
  const checks = [
    !!p.business_name,
    !!p.sector,
    !!p.description,
    !!p.products_services,
    !!p.target_audience,
    p.marketing_goals.length > 0,
    !!p.tone,
    p.social_networks.length > 0,
    !!p.logo_path,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
