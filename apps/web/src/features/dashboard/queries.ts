import "server-only";
import { createClient } from "@/lib/supabase/server";
import { dailyConsumption, type DailyPoint } from "./consumption";
import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];

export type DashboardData = {
  wallet: { balance: number; reserved: number };
  subscription: {
    status: Database["public"]["Enums"]["subscription_status"];
    planName: string;
    monthlyCredits: number;
    periodEnd: string | null;
  } | null;
  accessMode: Database["public"]["Enums"]["access_mode"];
  counts: { ideas: number; finalPosts: number; drafts: number };
  recentPosts: Pick<Tables["posts"]["Row"], "id" | "title" | "platform" | "status" | "updated_at">[];
  ideas: Pick<Tables["content_ideas"]["Row"], "id" | "title" | "platform" | "format" | "hook" | "is_favorite">[];
  consumption: DailyPoint[];
  consumedTotal: number;
};

const LIVE_STATUSES = ["trialing", "active", "past_due", "unpaid", "incomplete", "paused"] as const;

/** Toutes les données du tableau de bord, lues avec les droits de l'utilisateur (RLS). */
export async function getDashboardData(organizationId: string): Promise<DashboardData> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString();
  const count = { count: "exact" as const, head: true };

  const [wallet, org, subscription, ideasCount, finalCount, draftCount, recentPosts, ideas, captures] =
    await Promise.all([
      supabase.from("credit_wallets").select("balance, reserved").eq("organization_id", organizationId).maybeSingle(),
      supabase.from("organizations").select("access_mode").eq("id", organizationId).single(),
      supabase
        .from("subscriptions")
        .select("status, current_period_end, plan:plans (name, monthly_credits)")
        .eq("organization_id", organizationId)
        .in("status", [...LIVE_STATUSES])
        .maybeSingle(),
      supabase
        .from("content_ideas")
        .select("id", count)
        .eq("organization_id", organizationId)
        .is("deleted_at", null)
        .neq("status", "archived"),
      supabase.from("posts").select("id", count).eq("organization_id", organizationId).is("deleted_at", null).eq("status", "final"),
      supabase.from("posts").select("id", count).eq("organization_id", organizationId).is("deleted_at", null).eq("status", "draft"),
      supabase
        .from("posts")
        .select("id, title, platform, status, updated_at")
        .eq("organization_id", organizationId)
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(5),
      supabase
        .from("content_ideas")
        .select("id, title, platform, format, hook, is_favorite")
        .eq("organization_id", organizationId)
        .is("deleted_at", null)
        .in("status", ["new", "saved"])
        .order("is_favorite", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(3),
      supabase
        .from("credit_transactions")
        .select("credits, created_at")
        .eq("organization_id", organizationId)
        .eq("type", "capture")
        .gte("created_at", since),
    ]);

  for (const r of [wallet, org, subscription, ideasCount, finalCount, draftCount, recentPosts, ideas, captures]) {
    if (r.error) throw r.error;
  }

  const consumption = dailyConsumption(captures.data ?? []);
  const plan = subscription.data?.plan;

  return {
    wallet: wallet.data ?? { balance: 0, reserved: 0 },
    subscription:
      subscription.data && plan
        ? {
            status: subscription.data.status,
            planName: plan.name,
            monthlyCredits: plan.monthly_credits,
            periodEnd: subscription.data.current_period_end,
          }
        : null,
    accessMode: org.data!.access_mode,
    counts: { ideas: ideasCount.count ?? 0, finalPosts: finalCount.count ?? 0, drafts: draftCount.count ?? 0 },
    recentPosts: recentPosts.data ?? [],
    ideas: ideas.data ?? [],
    consumption,
    consumedTotal: consumption.reduce((s, p) => s + p.credits, 0),
  };
}
