import { expect, test } from "@playwright/test";
import Stripe from "stripe";
import { emailOf, loginAndWait } from "./helpers";
import {
  billingState,
  createTestUser,
  setStripeCustomer,
  sql,
} from "./supabase-admin";

/**
 * Stripe RÉEL en mode test, contre le site en ligne :
 *   E2E_BASE_URL=https://www.getbrio.fr pnpm exec playwright test e2e/live-stripe.spec.ts
 * La clé sk_test_… est injectée par le proxy de l'environnement de développement
 * (STRIPE_SECRET_KEY peut aussi être fournie). Les webhooks sont envoyés par Stripe
 * au site en ligne : ce test vérifie donc toute la chaîne de bout en bout.
 * Les renouvellements sont simulés avec une « horloge de test » Stripe.
 */
const stripe = new Stripe(
  process.env.STRIPE_SECRET_KEY ?? "sk_test_injecte_par_le_proxy",
  // Client fetch : passe par le proxy HTTPS de l'environnement de développement.
  { maxNetworkRetries: 2, httpClient: Stripe.createFetchHttpClient() },
);
const DAY = 24 * 3600;

async function waitFor<T>(
  read: () => Promise<T>,
  ok: (v: T) => boolean,
  label: string,
  timeoutMs = 90_000,
): Promise<T> {
  const start = Date.now();
  let last: T = await read();
  while (!ok(last)) {
    if (Date.now() - start > timeoutMs)
      throw new Error(
        `Délai dépassé : ${label} (dernier état ${JSON.stringify(last)})`,
      );
    await new Promise((r) => setTimeout(r, 2000));
    last = await read();
  }
  return last;
}

async function advance(clockId: string, to: number) {
  await stripe.testHelpers.testClocks.advance(clockId, { frozen_time: to });
  await waitFor(
    () => stripe.testHelpers.testClocks.retrieve(clockId),
    (c) => c.status === "ready",
    "horloge Stripe",
    120_000,
  );
}

test.describe.serial("Stripe en mode test (site en ligne)", () => {
  test.skip(
    !process.env.E2E_BASE_URL,
    "Uniquement contre le site en ligne (E2E_BASE_URL).",
  );
  test.setTimeout(300_000);

  test("le bouton « Choisir Pro » ouvre une vraie page de paiement Stripe", async ({
    page,
  }) => {
    await createTestUser(
      "stripe-a",
      { full_name: "Anne Stripe", company_name: "Boutique Anne" },
      { keepSignupBonus: true },
    );
    await sql(`update public.brand_profiles set onboarding_completed_at = now() where organization_id =
      (select o.id from public.organizations o join auth.users u on u.id = o.created_by where u.email = '${emailOf("stripe-a")}')`);
    // La page Stripe elle-même n'est pas chargée (hôte non autorisé ici) : on vérifie l'adresse.
    await page.route("https://checkout.stripe.com/**", (route) =>
      route.fulfill({ status: 200, body: "Stripe Checkout" }),
    );
    await loginAndWait(page, "stripe-a");
    await page.goto("/abonnement");
    await page
      .getByTestId("offre-pro")
      .getByRole("button", { name: "Choisir Pro" })
      .click();
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
      timeout: 30_000,
    });

    const plan = await sql<{
      stripe_product_id: string;
      stripe_price_id: string;
    }>(
      `select stripe_product_id, stripe_price_id from public.plans where code = 'pro'`,
    );
    const price = await stripe.prices.retrieve(plan[0]!.stripe_price_id);
    expect(price.unit_amount).toBe(3900);
    expect(price.currency).toBe("eur");
    const customer = await sql<{ stripe_customer_id: string }>(
      `select stripe_customer_id from public.organizations o join auth.users u on u.id = o.created_by where u.email = '${emailOf("stripe-a")}'`,
    );
    const c = (await stripe.customers.retrieve(
      customer[0]!.stripe_customer_id,
    )) as Stripe.Customer;
    expect(c.invoice_settings.footer).toContain("293 B");
  });

  test("paiement, portail client, renouvellement plafonné, hausse d'offre, échec de paiement, résiliation", async ({
    page,
  }) => {
    const email = emailOf("stripe-b");
    await createTestUser(
      "stripe-b",
      { full_name: "Bob Stripe", company_name: "Atelier Bob" },
      { keepSignupBonus: true },
    );
    await sql(`update public.brand_profiles set onboarding_completed_at = now() where organization_id =
      (select o.id from public.organizations o join auth.users u on u.id = o.created_by where u.email = '${email}')`);
    const readPrices = () =>
      sql<{ code: string; stripe_price_id: string | null }>(
        `select code, stripe_price_id from public.plans where code in ('pro', 'business')`,
      );
    let plans = await readPrices();
    const priceOf = (code: string) =>
      plans.find((p) => p.code === code)?.stripe_price_id;
    expect(
      priceOf("pro"),
      "prix Stripe de l'offre Pro (créé au premier test)",
    ).toBeTruthy();

    const start = Math.floor(Date.now() / 1000);
    const clock = await stripe.testHelpers.testClocks.create({
      frozen_time: start,
      name: "Brio e2e",
    });
    try {
      const orgRow = await sql<{ id: string }>(
        `select o.id from public.organizations o join auth.users u on u.id = o.created_by where u.email = '${email}'`,
      );
      const orgId = orgRow[0]!.id;
      const customer = await stripe.customers.create({
        test_clock: clock.id,
        name: "Atelier Bob",
        metadata: { organization_id: orgId },
        payment_method: "pm_card_visa",
        invoice_settings: { default_payment_method: "pm_card_visa" },
      });
      await setStripeCustomer(email, customer.id);

      // 1. Paiement accepté → abonnement actif, 30 + 400 crédits.
      const sub = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price: priceOf("pro")! }],
        metadata: { organization_id: orgId },
      });
      expect(sub.status).toBe("active");
      await waitFor(
        () => billingState(email),
        (s) => s.balance === 430 && s.status === "active",
        "crédits de la souscription",
      );

      // Portail client réel : ouvert depuis la page Abonnement (crée aussi les prix des autres offres).
      await page.route("https://billing.stripe.com/**", (route) =>
        route.fulfill({ status: 200, body: "Portail Stripe" }),
      );
      await loginAndWait(page, "stripe-b");
      await page.goto("/abonnement");
      await expect(page.getByTestId("solde-credits")).toHaveText("430");
      await page.getByRole("button", { name: "Gérer mon abonnement" }).click();
      await page.waitForURL(/^https:\/\/billing\.stripe\.com\//, {
        timeout: 60_000,
      });
      plans = await readPrices();
      expect(
        priceOf("business"),
        "prix Stripe de l'offre Business",
      ).toBeTruthy();

      // 2. Renouvellement un mois plus tard → report plafonné à 800.
      await advance(clock.id, start + 32 * DAY);
      await waitFor(
        () => billingState(email),
        (s) => s.balance === 800,
        "crédits du renouvellement",
      );

      // 3. Hausse vers Business en cours de mois → +600 crédits, facturés au prorata.
      {
        const item = sub.items.data[0]!;
        await stripe.subscriptions.update(sub.id, {
          items: [{ id: item.id, price: priceOf("business")! }],
          proration_behavior: "always_invoice",
        });
        await waitFor(
          () => billingState(email),
          (s) => s.balance === 1400 && s.plan === "business",
          "hausse d'offre",
        );
      }

      // 4. Carte refusée au renouvellement → abonnement « paiement en retard ».
      await stripe.paymentMethods
        .attach("pm_card_chargeCustomerFail", { customer: customer.id })
        .then((pm) =>
          stripe.customers.update(customer.id, {
            invoice_settings: { default_payment_method: pm.id },
          }),
        );
      await advance(clock.id, start + 64 * DAY);
      await waitFor(
        () => billingState(email),
        (s) => s.status === "past_due",
        "échec de paiement",
      );
      const before = (await billingState(email)).balance;

      // 5. Résiliation → plus d'accès abonnement, crédits restants conservés.
      await stripe.subscriptions.cancel(sub.id);
      const end = await waitFor(
        () => billingState(email),
        (s) => s.status === "canceled",
        "résiliation",
      );
      expect(end.access_mode).toBe("none");
      expect(end.balance).toBe(before);
      expect(end.events).toBeGreaterThanOrEqual(5);
    } finally {
      await stripe.testHelpers.testClocks.del(clock.id).catch(() => undefined);
    }
  });
});
