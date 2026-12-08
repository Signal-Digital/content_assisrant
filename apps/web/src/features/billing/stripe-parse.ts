/**
 * Lecture des objets Stripe reçus par webhook (fonctions pures, testées).
 * Aucun appel réseau : tout ce qui est nécessaire est dans l'événement signé.
 */
import type Stripe from "stripe";
import type { Database } from "@/lib/supabase/database.types";

export type SubscriptionStatus =
  Database["public"]["Enums"]["subscription_status"];

const STATUS: Record<Stripe.Subscription.Status, SubscriptionStatus> = {
  active: "active",
  trialing: "trialing",
  past_due: "past_due",
  unpaid: "unpaid",
  incomplete: "incomplete",
  incomplete_expired: "canceled",
  canceled: "canceled",
  paused: "paused",
};

export function mapSubscriptionStatus(
  status: Stripe.Subscription.Status,
): SubscriptionStatus {
  return STATUS[status] ?? "incomplete";
}

const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);
const toIso = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000).toISOString() : null;

export type ParsedSubscription = {
  id: string;
  customerId: string | null;
  organizationId: string | null;
  productId: string | null;
  status: SubscriptionStatus;
  periodStart: string | null;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
};

/** Abonnement Stripe → données à enregistrer (une seule offre par abonnement). */
export function parseSubscription(
  sub: Stripe.Subscription,
): ParsedSubscription {
  const item = sub.items?.data?.[0];
  return {
    id: sub.id,
    customerId: idOf(sub.customer),
    organizationId: sub.metadata?.organization_id || null,
    productId: item
      ? idOf(item.price?.product as string | { id: string } | null)
      : null,
    status: mapSubscriptionStatus(sub.status),
    periodStart: toIso(item?.current_period_start),
    periodEnd: toIso(item?.current_period_end),
    // Résiliation programmée : ancienne option (cancel_at_period_end) ou date de fin (cancel_at).
    cancelAtPeriodEnd: !!sub.cancel_at_period_end || !!sub.cancel_at,
  };
}

export type ParsedInvoice = {
  id: string;
  customerId: string | null;
  subscriptionId: string | null;
  organizationId: string | null;
  billingReason: Stripe.Invoice.BillingReason | null;
  amountPaid: number;
  /** Produit facturé en plein (création / renouvellement). */
  productId: string | null;
  /** Changement d'offre en cours de mois : ancien et nouveau produit (lignes au prorata). */
  proration: {
    fromProductId: string | null;
    toProductId: string | null;
  } | null;
};

function lineProduct(line: Stripe.InvoiceLineItem): string | null {
  return idOf(line.pricing?.price_details?.product ?? null);
}

function isProration(line: Stripe.InvoiceLineItem): boolean {
  const p = line.parent;
  return !!(
    p?.subscription_item_details?.proration ||
    p?.invoice_item_details?.proration
  );
}

/** Facture Stripe → informations utiles à l'attribution des crédits. */
export function parseInvoice(invoice: Stripe.Invoice): ParsedInvoice {
  const details = invoice.parent?.subscription_details ?? null;
  const lines = invoice.lines?.data ?? [];
  const full = lines.find((l) => !isProration(l) && l.amount >= 0);
  const prorations = lines.filter(isProration);
  const credit = prorations.find((l) => l.amount < 0);
  const debit = prorations.find((l) => l.amount > 0);
  return {
    id: invoice.id!,
    customerId: idOf(invoice.customer),
    subscriptionId: idOf(details?.subscription ?? null),
    organizationId: details?.metadata?.organization_id || null,
    billingReason: invoice.billing_reason,
    amountPaid: invoice.amount_paid ?? 0,
    productId: full ? lineProduct(full) : null,
    proration: prorations.length
      ? {
          fromProductId: credit ? lineProduct(credit) : null,
          toProductId: debit ? lineProduct(debit) : null,
        }
      : null,
  };
}

/** Facture qui ouvre droit aux crédits du mois (première facture ou renouvellement). */
export function grantsMonthlyCredits(inv: ParsedInvoice): boolean {
  return (
    inv.billingReason === "subscription_create" ||
    inv.billingReason === "subscription_cycle"
  );
}

/** Passage à une offre supérieure en cours de mois : on crédite la différence, une fois. */
export function upgradeCredits(from: number | null, to: number | null): number {
  if (from === null || to === null) return 0;
  return Math.max(to - from, 0);
}
