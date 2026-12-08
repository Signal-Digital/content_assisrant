"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, canEditOrganization } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, stripeConfigured } from "@/lib/stripe";
import { publicEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import {
  ensurePortalConfiguration,
  ensureStripeCustomer,
  ensureStripePrice,
} from "./stripe-setup";
import { LIVE_STATUSES } from "./constants";

const planCodeSchema = z.string().regex(/^[a-z0-9_-]{2,40}$/);

/** Ouvre le paiement Stripe (Checkout) pour l'offre choisie. */
export async function startCheckoutAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!canEditOrganization(user)) redirect("/abonnement?erreur=droits");
  if (user.organization.status !== "active")
    redirect("/abonnement?erreur=suspendue");
  if (!stripeConfigured()) redirect("/abonnement?erreur=indisponible");
  const code = planCodeSchema.safeParse(formData.get("plan"));
  if (!code.success) redirect("/abonnement?erreur=offre");

  const admin = createAdminClient();
  const orgId = user.organization.id;
  const [{ data: plan }, { data: live }] = await Promise.all([
    admin
      .from("plans")
      .select("*")
      .eq("code", code.data)
      .eq("is_public", true)
      .eq("is_active", true)
      .maybeSingle(),
    admin
      .from("subscriptions")
      .select("source")
      .eq("organization_id", orgId)
      .in("status", [...LIVE_STATUSES])
      .maybeSingle(),
  ]);
  if (!plan || plan.price_cents === null) redirect("/abonnement?erreur=offre");
  // Un abonnement payant existe déjà : le changement d'offre se fait dans le portail.
  if (live?.source === "stripe") redirect("/abonnement?erreur=deja-abonne");

  let url: string | null = null;
  try {
    const priceId = await ensureStripePrice(plan);
    const customerId = await ensureStripeCustomer(
      user.organization,
      user.email,
    );
    const site = publicEnv().NEXT_PUBLIC_SITE_URL;
    const session = await getStripe().checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: orgId,
      line_items: [{ price: priceId, quantity: 1 }],
      locale: "fr",
      billing_address_collection: "required",
      customer_update: { name: "auto", address: "auto" },
      metadata: { organization_id: orgId, plan_code: plan.code },
      subscription_data: {
        metadata: { organization_id: orgId, plan_code: plan.code },
      },
      success_url: `${site}/abonnement?paiement=ok`,
      cancel_url: `${site}/abonnement?paiement=annule`,
    });
    url = session.url;
  } catch (err) {
    logger.error({ err, orgId, plan: plan.code }, "billing.checkout_failed");
  }
  if (!url) redirect("/abonnement?erreur=paiement");
  redirect(url);
}

/** Ouvre le Portail client Stripe (carte, factures, changement d'offre, résiliation). */
export async function openPortalAction(): Promise<void> {
  const user = await requireUser();
  if (!canEditOrganization(user)) redirect("/abonnement?erreur=droits");
  if (!stripeConfigured()) redirect("/abonnement?erreur=indisponible");

  const admin = createAdminClient();
  const { data: org } = await admin
    .from("organizations")
    .select("stripe_customer_id")
    .eq("id", user.organization.id)
    .single();
  if (!org?.stripe_customer_id) redirect("/abonnement?erreur=portail");

  let url: string | null = null;
  try {
    const { data: plans } = await admin
      .from("plans")
      .select("*")
      .eq("is_public", true)
      .eq("is_active", true)
      .not("price_cents", "is", null)
      .order("sort_order");
    const prices = [];
    for (const plan of plans ?? []) {
      const priceId = await ensureStripePrice(plan);
      const { data: synced } = await admin
        .from("plans")
        .select("stripe_product_id")
        .eq("id", plan.id)
        .single();
      prices.push({ productId: synced!.stripe_product_id!, priceId });
    }
    const configuration = await ensurePortalConfiguration(prices);
    const session = await getStripe().billingPortal.sessions.create({
      customer: org.stripe_customer_id,
      configuration,
      locale: "fr",
      return_url: `${publicEnv().NEXT_PUBLIC_SITE_URL}/abonnement`,
    });
    url = session.url;
  } catch (err) {
    logger.error({ err, orgId: user.organization.id }, "billing.portal_failed");
  }
  if (!url) redirect("/abonnement?erreur=portail");
  redirect(url);
}
