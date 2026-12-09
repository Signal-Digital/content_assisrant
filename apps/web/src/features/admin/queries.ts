import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

type Fns = Database["public"]["Functions"];
export type AdminOverview = {
  mrr_cents: number;
  paying_orgs: number;
  past_due_orgs: number;
  manual_orgs: number;
  total_orgs: number;
  suspended_orgs: number;
  signups_30d: number;
  active_orgs_30d: number;
  generations_30d: number;
  failed_30d: number;
  ai_cost_usd_30d: number;
  credits_consumed_30d: number;
  credits_outstanding: number;
  usd_to_eur_rate: number;
};
export type AdminOrgRow = Fns["admin_organizations"]["Returns"][number];
export type AiCostRow = Fns["admin_ai_costs"]["Returns"][number];

const must = <T>(r: { data: T | null; error: unknown }): T => {
  if (r.error) throw r.error;
  return r.data as T;
};

export async function getOverview(): Promise<AdminOverview> {
  const v = must(await createAdminClient().rpc("admin_overview")) as Record<
    string,
    unknown
  >;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [k, Number(x)]),
  ) as AdminOverview;
}

export async function getAiCosts(days: number): Promise<AiCostRow[]> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  return (
    must(await createAdminClient().rpc("admin_ai_costs", { p_since: since })) ??
    []
  );
}

export async function listOrganizations(
  search: string | undefined,
  page: number,
) {
  const rows =
    must(
      await createAdminClient().rpc("admin_organizations", {
        p_search: search || undefined,
        p_limit: 50,
        p_offset: (page - 1) * 50,
      }),
    ) ?? [];
  return { rows, total: Number(rows[0]?.total_count ?? 0) };
}

/** Coût IA par entreprise sur la période (les plus coûteuses d'abord). */
export async function topCostOrganizations(days: number, limit = 10) {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ai_generations")
    .select(
      "organization_id, cost_usd_estimated, credits_charged, status, organization:organizations (name)",
    )
    .gte("created_at", since)
    .limit(10000);
  if (error) throw error;
  const map = new Map<
    string,
    { id: string; name: string; cost: number; credits: number; calls: number }
  >();
  for (const g of data ?? []) {
    const e = map.get(g.organization_id) ?? {
      id: g.organization_id,
      name: g.organization?.name ?? "—",
      cost: 0,
      credits: 0,
      calls: 0,
    };
    e.cost += Number(g.cost_usd_estimated ?? 0);
    e.credits += g.status === "succeeded" ? (g.credits_charged ?? 0) : 0;
    e.calls += 1;
    map.set(g.organization_id, e);
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost).slice(0, limit);
}

export async function getOrganizationDetail(id: string) {
  const admin = createAdminClient();
  const [org, wallet, members, subs, history, costs, plans] = await Promise.all(
    [
      admin.from("organizations").select("*").eq("id", id).maybeSingle(),
      admin
        .from("credit_wallets")
        .select("balance, reserved")
        .eq("organization_id", id)
        .maybeSingle(),
      admin.rpc("admin_organization_members", { p_org: id }),
      admin
        .from("subscriptions")
        .select(
          "id, source, status, current_period_end, cancel_at_period_end, stripe_subscription_id, notes, created_at, plan:plans (code, name)",
        )
        .eq("organization_id", id)
        .order("created_at", { ascending: false })
        .limit(10),
      admin
        .from("credit_transactions")
        .select(
          "id, type, amount, credits, balance_after, operation_key, reason, created_at, actor_id",
        )
        .eq("organization_id", id)
        .not("type", "in", "(reserve,release)")
        .order("created_at", { ascending: false })
        .limit(30),
      admin
        .from("ai_generations")
        .select(
          "operation_key, status, cost_usd_estimated, credits_charged, created_at, model",
        )
        .eq("organization_id", id)
        .gte("created_at", new Date(Date.now() - 30 * 86400_000).toISOString())
        .order("created_at", { ascending: false })
        .limit(500),
      admin
        .from("plans")
        .select("code, name, is_public")
        .eq("is_active", true)
        .order("sort_order"),
    ],
  );
  for (const r of [org, wallet, members, subs, history, costs, plans])
    if (r.error) throw r.error;
  if (!org.data) return null;
  const gens = costs.data ?? [];
  return {
    org: org.data,
    wallet: wallet.data ?? { balance: 0, reserved: 0 },
    members: members.data ?? [],
    subscriptions: subs.data ?? [],
    history: history.data ?? [],
    usage: {
      calls: gens.length,
      failed: gens.filter((g) => g.status === "failed").length,
      costUsd: gens.reduce((s, g) => s + Number(g.cost_usd_estimated ?? 0), 0),
      credits: gens
        .filter((g) => g.status === "succeeded")
        .reduce((s, g) => s + (g.credits_charged ?? 0), 0),
    },
    plans: plans.data ?? [],
  };
}

export async function listPlans() {
  return (
    must(
      await createAdminClient().from("plans").select("*").order("sort_order"),
    ) ?? []
  );
}

export async function listOperationCosts() {
  const admin = createAdminClient();
  const [ops, pricing] = await Promise.all([
    admin.from("credit_operation_costs").select("*").order("operation_key"),
    admin.from("ai_model_pricing").select("*").order("provider").order("model"),
  ]);
  if (ops.error) throw ops.error;
  if (pricing.error) throw pricing.error;
  return { operations: ops.data ?? [], pricing: pricing.data ?? [] };
}

export async function getSettings() {
  return (
    must(
      await createAdminClient()
        .from("platform_settings")
        .select("key, value, description, updated_at")
        .order("key"),
    ) ?? []
  );
}

export async function listStaff() {
  return must(await createAdminClient().rpc("admin_staff")) ?? [];
}

export async function listAudit(
  filters: { action?: string; org?: string },
  page: number,
) {
  let q = createAdminClient()
    .from("audit_logs")
    .select(
      "id, actor_id, actor_role, organization_id, action, target_type, target_id, metadata, created_at, organization:organizations (name)",
      {
        count: "exact",
      },
    )
    .order("created_at", { ascending: false })
    .range((page - 1) * 50, page * 50 - 1);
  if (filters.action) q = q.ilike("action", `${filters.action}%`);
  if (filters.org) q = q.eq("organization_id", filters.org);
  const { data, error, count } = await q;
  if (error) throw error;
  const actorIds = [
    ...new Set(
      (data ?? []).map((r) => r.actor_id).filter((x): x is string => !!x),
    ),
  ];
  const emails = new Map<string, string>();
  if (actorIds.length) {
    const admin = createAdminClient();
    for (const id of actorIds) {
      const { data: u } = await admin.auth.admin.getUserById(id);
      if (u?.user?.email) emails.set(id, u.user.email);
    }
  }
  return {
    rows: (data ?? []).map((r) => ({
      ...r,
      actorEmail: r.actor_id ? (emails.get(r.actor_id) ?? null) : null,
    })),
    total: count ?? 0,
  };
}

/** Limites de l'offre gratuite Supabase (à relever lors du passage à l'offre Pro). */
export const STORAGE_LIMITS = { files: 1024 ** 3, database: 500 * 1024 ** 2 };

export async function getStorageUsage() {
  const rows = must(await createAdminClient().rpc("admin_storage_usage")) as {
    bucket: string;
    files: number;
    bytes: number;
  }[];
  const database = Number(rows.find((r) => r.bucket === "database")?.bytes ?? 0);
  const buckets = rows.filter((r) => r.bucket !== "database");
  const files = buckets.reduce((n, r) => n + Number(r.bytes), 0);
  return {
    buckets,
    files,
    database,
    filesRatio: files / STORAGE_LIMITS.files,
    databaseRatio: database / STORAGE_LIMITS.database,
  };
}

/** Dernière exécution de chaque tâche planifiée (null si elle n'a jamais tourné). */
export async function getLastCronRun(job: string) {
  const { data } = await createAdminClient()
    .from("cron_runs")
    .select("ok, details, ran_at")
    .eq("job", job)
    .order("ran_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return { ...data, late: Date.now() - new Date(data.ran_at).getTime() > 36 * 3_600_000 };
}
