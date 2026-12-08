import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, stripeConfigured } from "@/lib/stripe";
import { logger } from "@/lib/logger";
import type { Database } from "@/lib/supabase/database.types";
import { LIVE_STATUSES } from "./constants";

type Tables = Database["public"]["Tables"];

export type PlanCard = Pick<
  Tables["plans"]["Row"],
  | "id"
  | "code"
  | "name"
  | "description"
  | "price_cents"
  | "currency"
  | "monthly_credits"
  | "credit_rollover"
  | "rollover_cap"
> & { highlights: string[]; recommended: boolean };

export type HistoryRow = {
  id: string;
  type: Database["public"]["Enums"]["credit_tx_type"];
  /** Variation du solde vue par le client (négative pour une consommation). */
  delta: number;
  label: string;
  createdAt: string;
};

export type InvoiceRow = {
  id: string;
  number: string | null;
  date: string;
  amountCents: number;
  currency: string;
  status: string | null;
  url: string | null;
  pdf: string | null;
};

export type BillingData = {
  wallet: { balance: number; reserved: number };
  plans: PlanCard[];
  subscription: {
    source: Database["public"]["Enums"]["subscription_source"];
    status: Database["public"]["Enums"]["subscription_status"];
    planCode: string;
    planName: string;
    monthlyCredits: number;
    periodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  accessMode: Database["public"]["Enums"]["access_mode"];
  hasStripeCustomer: boolean;
  history: HistoryRow[];
};

const HISTORY_LABELS: Partial<Record<HistoryRow["type"], string>> = {
  grant_subscription: "Crédits de l'abonnement",
  grant_manual: "Crédits offerts",
  purchase: "Achat de crédits",
  refund: "Remboursement",
  adjustment: "Ajustement",
  expiry: "Crédits expirés",
};

/** Données de la page Abonnement, lues avec les droits de l'utilisateur (RLS). */
export async function getBillingData(
  organizationId: string,
): Promise<BillingData> {
  const supabase = await createClient();
  const [wallet, org, plans, subscription, history, operations] =
    await Promise.all([
      supabase
        .from("credit_wallets")
        .select("balance, reserved")
        .eq("organization_id", organizationId)
        .maybeSingle(),
      supabase
        .from("organizations")
        .select("access_mode, stripe_customer_id")
        .eq("id", organizationId)
        .single(),
      supabase
        .from("plans")
        .select(
          "id, code, name, description, price_cents, currency, monthly_credits, credit_rollover, rollover_cap, features",
        )
        .eq("is_public", true)
        .eq("is_active", true)
        .not("price_cents", "is", null)
        .order("sort_order"),
      supabase
        .from("subscriptions")
        .select(
          "source, status, current_period_end, cancel_at_period_end, plan:plans (code, name, monthly_credits)",
        )
        .eq("organization_id", organizationId)
        .in("status", [...LIVE_STATUSES])
        .maybeSingle(),
      // Réservations et remboursements automatiques exclus : seule la consommation finale compte.
      supabase
        .from("credit_transactions")
        .select("id, type, amount, credits, operation_key, reason, created_at")
        .eq("organization_id", organizationId)
        .not("type", "in", "(reserve,release)")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("credit_operation_costs").select("operation_key, label"),
    ]);
  for (const r of [wallet, org, plans, subscription, history, operations]) {
    if (r.error) throw r.error;
  }

  const opLabels = new Map(
    (operations.data ?? []).map((o) => [o.operation_key, o.label]),
  );
  const plan = subscription.data?.plan;

  return {
    wallet: wallet.data ?? { balance: 0, reserved: 0 },
    plans: (plans.data ?? []).map(({ features, ...p }) => {
      const f = (features ?? {}) as {
        highlights?: unknown;
        recommended?: unknown;
      };
      return {
        ...p,
        highlights: Array.isArray(f.highlights)
          ? f.highlights.filter((h): h is string => typeof h === "string")
          : [],
        recommended: f.recommended === true,
      };
    }),
    subscription:
      subscription.data && plan
        ? {
            source: subscription.data.source,
            status: subscription.data.status,
            planCode: plan.code,
            planName: plan.name,
            monthlyCredits: plan.monthly_credits,
            periodEnd: subscription.data.current_period_end,
            cancelAtPeriodEnd: subscription.data.cancel_at_period_end,
          }
        : null,
    accessMode: org.data!.access_mode,
    hasStripeCustomer: !!org.data!.stripe_customer_id,
    history: (history.data ?? []).map((t) => ({
      id: t.id,
      type: t.type,
      delta: t.type === "capture" ? -t.credits : t.amount,
      label:
        t.type === "capture"
          ? (opLabels.get(t.operation_key ?? "") ?? "Utilisation de l'IA")
          : t.type === "grant_manual" ||
              t.type === "adjustment" ||
              t.type === "expiry"
            ? (t.reason ?? HISTORY_LABELS[t.type]!)
            : (HISTORY_LABELS[t.type] ?? t.type),
      createdAt: t.created_at,
    })),
  };
}

/** Dernières factures Stripe de l'entreprise (vide si le paiement en ligne n'est pas configuré). */
export async function getInvoices(
  organizationId: string,
): Promise<InvoiceRow[] | null> {
  if (!stripeConfigured()) return null;
  const { data } = await createAdminClient()
    .from("organizations")
    .select("stripe_customer_id")
    .eq("id", organizationId)
    .single();
  if (!data?.stripe_customer_id) return [];
  try {
    const list = await getStripe().invoices.list({
      customer: data.stripe_customer_id,
      limit: 12,
    });
    return list.data
      .filter((i) => i.status !== "draft")
      .map((i) => ({
        id: i.id!,
        number: i.number,
        date: new Date(i.created * 1000).toISOString(),
        amountCents: i.total,
        currency: i.currency,
        status: i.status,
        url: i.hosted_invoice_url ?? null,
        pdf: i.invoice_pdf ?? null,
      }));
  } catch (err) {
    logger.error({ err, organizationId }, "billing.invoices_failed");
    return null;
  }
}
