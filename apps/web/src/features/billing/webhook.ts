import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import {
  grantsMonthlyCredits,
  parseInvoice,
  parseSubscription,
  upgradeCredits,
  type ParsedInvoice,
} from "./stripe-parse";

type Admin = ReturnType<typeof createAdminClient>;

/** Événements écoutés (à cocher dans le tableau de bord Stripe). */
export const HANDLED_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
] as const;

export type WebhookOutcome = "processed" | "duplicate" | "ignored";

/**
 * Traite un événement Stripe (signature déjà vérifiée) une seule fois :
 * l'événement est enregistré dans stripe_events, puis marqué traité.
 * En cas d'erreur, l'exception remonte → réponse 500 → Stripe renvoie l'événement plus tard.
 */
export async function handleStripeEvent(
  event: Stripe.Event,
): Promise<WebhookOutcome> {
  const admin = createAdminClient();

  const { error: insertError } = await admin
    .from("stripe_events")
    .upsert(
      { id: event.id, type: event.type, livemode: event.livemode },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (insertError) throw insertError;
  const { data: row, error: readError } = await admin
    .from("stripe_events")
    .select("processed_at, attempts")
    .eq("id", event.id)
    .single();
  if (readError) throw readError;
  if (row.processed_at) return "duplicate";

  if (!(HANDLED_EVENTS as readonly string[]).includes(event.type)) {
    await markProcessed(admin, event.id, null);
    return "ignored";
  }

  try {
    const orgId = await dispatch(admin, event);
    await markProcessed(admin, event.id, orgId);
    return "processed";
  } catch (err) {
    await admin
      .from("stripe_events")
      .update({
        attempts: row.attempts + 1,
        last_error: String((err as Error)?.message ?? err).slice(0, 2000),
      })
      .eq("id", event.id);
    throw err;
  }
}

async function markProcessed(admin: Admin, id: string, orgId: string | null) {
  const { error } = await admin
    .from("stripe_events")
    .update({
      processed_at: new Date().toISOString(),
      organization_id: orgId,
      last_error: null,
    })
    .eq("id", id);
  if (error) throw error;
}

async function dispatch(
  admin: Admin,
  event: Stripe.Event,
): Promise<string | null> {
  const eventAt = new Date(event.created * 1000).toISOString();
  switch (event.type) {
    case "checkout.session.completed":
      return onCheckoutCompleted(admin, event.data.object);
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return onSubscription(admin, event.data.object, eventAt);
    case "invoice.paid":
      return onInvoicePaid(admin, event.data.object);
    case "invoice.payment_failed":
      return onInvoiceFailed(admin, event.data.object);
    default:
      return null;
  }
}

/** Retrouve l'entreprise : métadonnées posées par Brio, contrôlées par le client Stripe. */
async function resolveOrganization(
  admin: Admin,
  metaOrgId: string | null,
  customerId: string | null,
): Promise<string> {
  if (customerId) {
    const { data } = await admin
      .from("organizations")
      .select("id")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    if (data) {
      if (metaOrgId && metaOrgId !== data.id) {
        throw new Error(
          `Incohérence : client ${customerId} rattaché à une autre entreprise.`,
        );
      }
      return data.id;
    }
  }
  if (metaOrgId) {
    const { data } = await admin
      .from("organizations")
      .select("id, stripe_customer_id")
      .eq("id", metaOrgId)
      .maybeSingle();
    if (
      data &&
      (!data.stripe_customer_id || data.stripe_customer_id === customerId)
    )
      return data.id;
  }
  throw new Error(
    `Entreprise introuvable pour le client Stripe ${customerId ?? "?"}.`,
  );
}

async function planByProduct(admin: Admin, productId: string | null) {
  if (!productId) throw new Error("Produit Stripe absent.");
  const { data, error } = await admin
    .from("plans")
    .select("id, code, monthly_credits")
    .eq("stripe_product_id", productId)
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw new Error(`Aucune offre liée au produit Stripe ${productId}.`);
  return data;
}

async function onCheckoutCompleted(
  admin: Admin,
  session: Stripe.Checkout.Session,
): Promise<string | null> {
  if (session.mode !== "subscription") return null;
  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : (session.customer?.id ?? null);
  // L'abonnement lui-même est enregistré par customer.subscription.created ; ici on
  // vérifie seulement le rattachement client ↔ entreprise.
  return resolveOrganization(
    admin,
    session.client_reference_id ?? session.metadata?.organization_id ?? null,
    customerId,
  );
}

async function onSubscription(
  admin: Admin,
  subscription: Stripe.Subscription,
  eventAt: string,
) {
  const sub = parseSubscription(subscription);
  const orgId = await resolveOrganization(
    admin,
    sub.organizationId,
    sub.customerId,
  );
  const plan = await planByProduct(admin, sub.productId);
  const { error } = await admin.rpc("subscription_sync_stripe", {
    p_org: orgId,
    p_plan: plan.id,
    p_stripe_subscription_id: sub.id,
    p_status: sub.status,
    p_period_start: sub.periodStart ?? eventAt,
    p_period_end: sub.periodEnd ?? eventAt,
    p_cancel_at_period_end: sub.cancelAtPeriodEnd,
    p_event_at: eventAt,
  });
  if (error) throw error;
  logger.info(
    { orgId, subscription: sub.id, status: sub.status, plan: plan.code },
    "billing.subscription_synced",
  );
  return orgId;
}

async function onInvoicePaid(admin: Admin, invoice: Stripe.Invoice) {
  const inv = parseInvoice(invoice);
  if (!inv.subscriptionId) return null; // facture hors abonnement : rien à créditer
  const orgId = await resolveOrganization(
    admin,
    inv.organizationId,
    inv.customerId,
  );

  if (grantsMonthlyCredits(inv)) {
    const plan = await planByProduct(admin, inv.productId);
    const { error } = await admin.rpc("credits_grant_period", {
      p_org: orgId,
      p_plan: plan.id,
      p_idempotency_key: `invoice:${inv.id}`,
      p_stripe_invoice_id: inv.id,
    });
    if (error) throw error;
    logger.info(
      { orgId, invoice: inv.id, plan: plan.code },
      "billing.monthly_credits_granted",
    );
  } else if (
    inv.billingReason === "subscription_update" &&
    inv.amountPaid > 0
  ) {
    await grantUpgrade(admin, orgId, inv);
  }
  return orgId;
}

/** Hausse d'offre en cours de mois : la différence de crédits est ajoutée tout de suite. */
async function grantUpgrade(admin: Admin, orgId: string, inv: ParsedInvoice) {
  if (!inv.proration?.toProductId) return;
  const to = await planByProduct(admin, inv.proration.toProductId);
  const from = inv.proration.fromProductId
    ? await planByProduct(admin, inv.proration.fromProductId)
    : null;
  const credits = upgradeCredits(
    from?.monthly_credits ?? null,
    to.monthly_credits,
  );
  if (credits <= 0) return;
  const { error } = await admin.rpc("credits_grant", {
    p_org: orgId,
    p_amount: credits,
    p_type: "grant_subscription",
    p_idempotency_key: `invoice:${inv.id}`,
    p_reason: `Changement d'offre : ${from ? `${from.code} → ` : ""}${to.code}`,
    p_stripe_invoice_id: inv.id,
  });
  if (error) throw error;
  logger.info(
    { orgId, invoice: inv.id, credits },
    "billing.upgrade_credits_granted",
  );
}

async function onInvoiceFailed(admin: Admin, invoice: Stripe.Invoice) {
  const inv = parseInvoice(invoice);
  if (!inv.subscriptionId) return null;
  const orgId = await resolveOrganization(
    admin,
    inv.organizationId,
    inv.customerId,
  );
  // Le statut « impayé » arrive par customer.subscription.updated ; Stripe relance le client par e-mail.
  logger.warn({ orgId, invoice: inv.id }, "billing.payment_failed");
  return orgId;
}
