import Stripe from "stripe";

/** Secret de signature des webhooks pour les tests locaux (jamais un vrai secret). */
/** Secret des tâches planifiées pour les tests locaux (la vraie valeur est sur Vercel). */
export const E2E_CRON_SECRET = "e2e-cron-secret-local-uniquement-0123456789";
export const E2E_WEBHOOK_SECRET = "whsec_e2e_brio_signature_locale";

let seq = 0;
const now = () => Math.floor(Date.now() / 1000);

/** Événement Stripe minimal, au format de l'API (seuls les champs lus par Brio sont remplis). */
export function stripeEvent(
  type: string,
  object: Record<string, unknown>,
  created = now(),
) {
  seq += 1;
  return {
    id: `evt_e2e_${Date.now()}_${seq}`,
    object: "event",
    api_version: "2026-11-18.endive",
    created,
    livemode: false,
    type,
    data: { object },
  };
}

export function subscriptionObject(o: {
  id: string;
  customer: string;
  orgId: string;
  product: string;
  status?: string;
  cancelAt?: number | null;
}) {
  return {
    id: o.id,
    object: "subscription",
    customer: o.customer,
    status: o.status ?? "active",
    cancel_at_period_end: false,
    cancel_at: o.cancelAt ?? null,
    metadata: { organization_id: o.orgId },
    items: {
      object: "list",
      data: [
        {
          id: `si_${o.id}`,
          price: { id: `price_${o.product}`, product: o.product },
          current_period_start: now(),
          current_period_end: now() + 30 * 24 * 3600,
        },
      ],
    },
  };
}

export function invoiceObject(o: {
  id: string;
  customer: string;
  subscription: string;
  orgId: string;
  reason: string;
  lines: { product: string; amount: number; proration?: boolean }[];
}) {
  return {
    id: o.id,
    object: "invoice",
    customer: o.customer,
    billing_reason: o.reason,
    amount_paid: o.lines.reduce((s, l) => s + l.amount, 0),
    parent: {
      type: "subscription_details",
      subscription_details: {
        subscription: o.subscription,
        metadata: { organization_id: o.orgId },
      },
    },
    lines: {
      object: "list",
      data: o.lines.map((l, i) => ({
        id: `il_${o.id}_${i}`,
        amount: l.amount,
        pricing: {
          type: "price_details",
          price_details: { price: `price_${l.product}`, product: l.product },
        },
        parent: {
          type: "subscription_item_details",
          subscription_item_details: { proration: !!l.proration },
        },
      })),
    },
  };
}

/** Corps et en-tête signés comme le ferait Stripe. */
export function signed(event: object, secret = E2E_WEBHOOK_SECRET) {
  const payload = JSON.stringify(event);
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  return { payload, header };
}
