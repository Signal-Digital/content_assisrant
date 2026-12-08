import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, type Stripe } from "@/lib/stripe";
import { logger } from "@/lib/logger";
import { publicEnv } from "@/lib/env";
import type { Database, Json } from "@/lib/supabase/database.types";

type Plan = Database["public"]["Tables"]["plans"]["Row"];

/** Mention obligatoire en franchise en base de TVA (micro-entreprise). */
export const VAT_MENTION = "TVA non applicable, art. 293 B du CGI";

/**
 * Garantit qu'une offre a son produit et son prix Stripe, conformes à la base.
 * Un prix Stripe n'étant pas modifiable, un changement de tarif crée un nouveau prix
 * (l'ancien est archivé ; les abonnés existants le gardent jusqu'à migration explicite).
 */
export async function ensureStripePrice(plan: Plan): Promise<string> {
  if (plan.price_cents === null || plan.price_cents <= 0) {
    throw new Error(`L'offre ${plan.code} n'a pas de prix public.`);
  }
  const stripe = getStripe();
  const admin = createAdminClient();

  let productId = plan.stripe_product_id;
  if (productId) {
    const product = await stripe.products.retrieve(productId).catch(() => null);
    if (!product || product.deleted) productId = null;
    else if (product.name !== `Brio ${plan.name}` || !product.active) {
      await stripe.products.update(productId, {
        name: `Brio ${plan.name}`,
        active: true,
      });
    }
  }
  if (!productId) {
    const product = await stripe.products.create(
      {
        name: `Brio ${plan.name}`,
        description: plan.description ?? undefined,
        metadata: { plan_code: plan.code },
      },
      { idempotencyKey: `brio-product-${plan.id}` },
    );
    productId = product.id;
  }

  if (plan.stripe_price_id && plan.stripe_product_id === productId) {
    const price = await stripe.prices
      .retrieve(plan.stripe_price_id)
      .catch(() => null);
    if (
      price?.active &&
      price.unit_amount === plan.price_cents &&
      price.currency === plan.currency &&
      price.recurring?.interval === plan.billing_interval
    ) {
      return price.id;
    }
  }

  const price = await stripe.prices.create(
    {
      product: productId,
      unit_amount: plan.price_cents,
      currency: plan.currency,
      recurring: { interval: plan.billing_interval as "month" | "year" },
      tax_behavior: "unspecified",
      metadata: { plan_code: plan.code },
    },
    {
      idempotencyKey: `brio-price-${plan.id}-${plan.price_cents}-${plan.currency}-${plan.billing_interval}`,
    },
  );
  await stripe.products.update(productId, { default_price: price.id });
  if (plan.stripe_price_id && plan.stripe_price_id !== price.id) {
    await stripe.prices
      .update(plan.stripe_price_id, { active: false })
      .catch(() => undefined);
  }
  const { error } = await admin
    .from("plans")
    .update({ stripe_product_id: productId, stripe_price_id: price.id })
    .eq("id", plan.id);
  if (error) throw error;
  logger.info({ plan: plan.code, price: price.id }, "billing.price_synced");
  return price.id;
}

/** Client Stripe de l'entreprise (créé une seule fois, même en cas de double clic). */
export async function ensureStripeCustomer(
  org: { id: string; name: string },
  email: string,
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("organizations")
    .select("stripe_customer_id")
    .eq("id", org.id)
    .single();
  if (error) throw error;
  if (data.stripe_customer_id) return data.stripe_customer_id;

  const customer = await getStripe().customers.create(
    {
      name: org.name,
      email: email || undefined,
      preferred_locales: ["fr"],
      invoice_settings: { footer: VAT_MENTION },
      metadata: { organization_id: org.id },
    },
    { idempotencyKey: `brio-customer-${org.id}` },
  );
  const { data: saved, error: saveError } = await admin
    .from("organizations")
    .update({ stripe_customer_id: customer.id })
    .eq("id", org.id)
    .is("stripe_customer_id", null)
    .select("stripe_customer_id");
  if (saveError) throw saveError;
  if (!saved?.length) {
    // Enregistré entre-temps par une autre requête : on garde celui de la base.
    const { data: again } = await admin
      .from("organizations")
      .select("stripe_customer_id")
      .eq("id", org.id)
      .single();
    return again!.stripe_customer_id!;
  }
  return customer.id;
}

const PORTAL_SETTING = "stripe_portal_configuration";

/**
 * Configuration du Portail client (créée par l'application, pas à la main) :
 * carte bancaire, factures, résiliation en fin de période, changement d'offre
 * (hausse immédiate au prorata, baisse à la fin de la période payée).
 */
export async function ensurePortalConfiguration(
  plans: { productId: string; priceId: string }[],
): Promise<string> {
  const stripe = getStripe();
  const admin = createAdminClient();
  const livemode = !(process.env.STRIPE_SECRET_KEY ?? "").includes("_test_");
  const site = publicEnv().NEXT_PUBLIC_SITE_URL;
  // Liens vers les pages légales (seulement sur une vraie adresse https).
  const legalLinks = site.startsWith("https://")
    ? { privacy_policy_url: `${site}/confidentialite`, terms_of_service_url: `${site}/conditions` }
    : {};
  const signature = [
    ...plans.map((p) => `${p.productId}:${p.priceId}`).sort(),
    `legal:${Object.values(legalLinks).join("|")}`,
  ].join(",");

  const { data } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", PORTAL_SETTING)
    .maybeSingle();
  const stored = (data?.value ?? {}) as Record<
    string,
    { id: string; signature: string } | undefined
  >;
  const current = stored[livemode ? "live" : "test"];
  if (current?.signature === signature) return current.id;

  const params: Stripe.BillingPortal.ConfigurationCreateParams = {
    name: "Brio",
    business_profile: { headline: "Gérez votre abonnement Brio", ...legalLinks },
    default_return_url: `${site}/abonnement`,
    features: {
      customer_update: {
        enabled: true,
        allowed_updates: ["name", "email", "address"],
      },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: {
        enabled: true,
        mode: "at_period_end",
        cancellation_reason: {
          enabled: true,
          options: [
            "too_expensive",
            "missing_features",
            "unused",
            "switched_service",
            "other",
          ],
        },
      },
      subscription_update: {
        enabled: plans.length > 1,
        default_allowed_updates: ["price"],
        products: plans.map((p) => ({
          product: p.productId,
          prices: [p.priceId],
        })),
        proration_behavior: "always_invoice",
        schedule_at_period_end: {
          conditions: [{ type: "decreasing_item_amount" }],
        },
      },
    },
  };
  const config = current
    ? await stripe.billingPortal.configurations.update(current.id, params)
    : await stripe.billingPortal.configurations.create(params);
  const value = {
    ...stored,
    [livemode ? "live" : "test"]: { id: config.id, signature },
  };
  await admin.from("platform_settings").upsert({
    key: PORTAL_SETTING,
    value: value as unknown as NonNullable<Json>,
    description:
      "Configuration du Portail client Stripe créée par l'application.",
  });
  return config.id;
}
