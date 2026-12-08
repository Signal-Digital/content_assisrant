import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type OrgRole = Database["public"]["Enums"]["org_role"];
type OrgStatus = Database["public"]["Enums"]["org_status"];

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  platformRole: Database["public"]["Enums"]["platform_role"];
  status: string;
  organization: { id: string; name: string; status: OrgStatus; role: OrgRole } | null;
};

/** Identifiant de l'utilisateur connecté (jeton vérifié), ou null. */
export const getAuthClaims = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return data.claims;
});

/** Utilisateur connecté + entreprise active. Mis en cache pour la durée de la requête. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const claims = await getAuthClaims();
  if (!claims) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, platform_role, status, default_organization_id")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!profile) return null;

  const { data: memberships } = await supabase
    .from("organization_members")
    .select("role, organization:organizations (id, name, status)")
    .eq("user_id", claims.sub);

  const list = (memberships ?? []).filter((m) => m.organization);
  const current =
    list.find((m) => m.organization!.id === profile.default_organization_id) ?? list[0] ?? null;

  return {
    id: profile.id,
    email: typeof claims.email === "string" ? claims.email : "",
    fullName: profile.full_name,
    platformRole: profile.platform_role,
    status: profile.status,
    organization: current
      ? {
          id: current.organization!.id,
          name: current.organization!.name,
          status: current.organization!.status,
          role: current.role,
        }
      : null,
  };
});

/** À appeler en tête de chaque page/action protégée. */
export async function requireUser(): Promise<CurrentUser & { organization: NonNullable<CurrentUser["organization"]> }> {
  const claims = await getAuthClaims();
  if (!claims) redirect("/connexion");
  const user = await getCurrentUser();
  // Profil sans accès (compte suspendu : les règles RLS masquent l'entreprise).
  if (!user || user.status !== "active" || !user.organization) redirect("/compte-suspendu");
  return user as CurrentUser & { organization: NonNullable<CurrentUser["organization"]> };
}

export function canEditOrganization(user: CurrentUser): boolean {
  return (
    !!user.organization &&
    user.organization.status === "active" &&
    (user.organization.role === "owner" || user.organization.role === "admin")
  );
}
