import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import {
  grantsMonthlyCredits,
  mapSubscriptionStatus,
  parseInvoice,
  parseSubscription,
  upgradeCredits,
} from "../stripe-parse";

const line = (product: string, amount: number, proration = false) =>
  ({
    amount,
    pricing: {
      type: "price_details",
      price_details: { price: "price_x", product },
    },
    parent: {
      type: "subscription_item_details",
      subscription_item_details: { proration },
    },
  }) as unknown as Stripe.InvoiceLineItem;

const invoice = (
  over: Partial<Stripe.Invoice>,
  lines: Stripe.InvoiceLineItem[],
) =>
  ({
    id: "in_1",
    customer: "cus_1",
    amount_paid: 3900,
    billing_reason: "subscription_create",
    parent: {
      type: "subscription_details",
      subscription_details: {
        subscription: "sub_1",
        metadata: { organization_id: "org-1" },
      },
    },
    lines: { data: lines },
    ...over,
  }) as unknown as Stripe.Invoice;

describe("lecture des événements Stripe", () => {
  it("traduit les statuts Stripe", () => {
    expect(mapSubscriptionStatus("active")).toBe("active");
    expect(mapSubscriptionStatus("incomplete_expired")).toBe("canceled");
    expect(mapSubscriptionStatus("past_due")).toBe("past_due");
  });

  it("lit un abonnement : entreprise, produit, période, résiliation", () => {
    const sub = parseSubscription({
      id: "sub_1",
      customer: "cus_1",
      status: "active",
      cancel_at_period_end: false,
      cancel_at: 1_800_000_000,
      metadata: { organization_id: "org-1" },
      items: {
        data: [
          {
            price: { product: "prod_pro" },
            current_period_start: 1_700_000_000,
            current_period_end: 1_702_592_000,
          },
        ],
      },
    } as unknown as Stripe.Subscription);
    expect(sub).toMatchObject({
      id: "sub_1",
      customerId: "cus_1",
      organizationId: "org-1",
      productId: "prod_pro",
      status: "active",
      cancelAtPeriodEnd: true,
      periodStart: new Date(1_700_000_000_000).toISOString(),
    });
  });

  it("première facture : crédits du mois pour le produit facturé", () => {
    const inv = parseInvoice(invoice({}, [line("prod_pro", 3900)]));
    expect(inv).toMatchObject({
      subscriptionId: "sub_1",
      organizationId: "org-1",
      productId: "prod_pro",
      proration: null,
    });
    expect(grantsMonthlyCredits(inv)).toBe(true);
  });

  it("changement d'offre : ancien et nouveau produit lus sur les lignes au prorata", () => {
    const inv = parseInvoice(
      invoice({ billing_reason: "subscription_update" }, [
        line("prod_ess", -900, true),
        line("prod_pro", 1900, true),
      ]),
    );
    expect(grantsMonthlyCredits(inv)).toBe(false);
    expect(inv.proration).toEqual({
      fromProductId: "prod_ess",
      toProductId: "prod_pro",
    });
  });

  it("hausse d'offre : seule la différence est créditée, jamais un montant négatif", () => {
    expect(upgradeCredits(150, 400)).toBe(250);
    expect(upgradeCredits(1000, 400)).toBe(0);
    expect(upgradeCredits(null, 400)).toBe(0);
  });

  it("facture manuelle (hors abonnement) : aucun crédit", () => {
    const inv = parseInvoice(
      invoice({ billing_reason: "manual", parent: null }, [
        line("prod_pro", 3900),
      ]),
    );
    expect(inv.subscriptionId).toBeNull();
    expect(grantsMonthlyCredits(inv)).toBe(false);
  });
});
