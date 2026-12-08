import { expect, test, type APIRequestContext } from "@playwright/test";
import { emailOf, loginAndWait } from "./helpers";
import { billingState, setStripeCustomer } from "./supabase-admin";
import {
  invoiceObject,
  signed,
  stripeEvent,
  subscriptionObject,
} from "./stripe-events";

/**
 * Abonnements : page, bonus d'inscription, et webhooks Stripe SIGNÉS localement
 * (même format et même vérification de signature que Stripe ; aucun appel à Stripe).
 * Le paiement réel en mode test Stripe est vérifié à part, sur le site en ligne.
 */
async function send(request: APIRequestContext, event: object) {
  const { payload, header } = signed(event);
  return request.post("/api/stripe/webhook", {
    data: payload,
    headers: { "content-type": "application/json", "stripe-signature": header },
  });
}

test.describe.serial("Abonnement et crédits", () => {
  const zoe = emailOf("zoe");
  const yann = emailOf("yann");
  const sub = `sub_e2e_${Date.now()}`;
  const customer = `cus_e2e_zoe_${Date.now()}`;
  let orgId = "";

  test.beforeAll(async () => {
    orgId = await setStripeCustomer(zoe, customer);
  });

  test("une nouvelle entreprise voit ses 30 crédits offerts et les offres", async ({
    page,
  }) => {
    await loginAndWait(page, "zoe");
    await page.goto("/abonnement");
    await expect(page.getByTestId("solde-credits")).toHaveText("30");
    await expect(page.getByTestId("abonnement-actuel")).toContainText(
      "Essai gratuit",
    );
    await expect(page.getByTestId("historique-credits")).toContainText(
      "Crédits offerts à l'inscription",
    );
    await expect(page.getByTestId("historique-credits")).toContainText("+30");

    await expect(page.getByTestId("offre-essentiel")).toContainText("19 €");
    await expect(page.getByTestId("offre-pro")).toContainText("39 €");
    await expect(page.getByTestId("offre-pro")).toContainText("Recommandé");
    await expect(page.getByTestId("offre-business")).toContainText("79 €");
    await expect(page.getByTestId("offre-business")).toContainText(
      "1 000 crédits par mois",
    );
    await expect(
      page.getByText("TVA non applicable, art. 293 B du CGI"),
    ).toBeVisible();
    await expect(page.getByTestId("couts-operations")).toContainText("crédit");

    // Sans clé Stripe sur ce serveur de test : souscription impossible, et c'est annoncé.
    await expect(page.getByTestId("paiement-indisponible")).toBeVisible();
    await expect(
      page
        .getByTestId("offre-pro")
        .getByRole("button", { name: "Choisir Pro" }),
    ).toBeDisabled();
  });

  test("le webhook refuse un événement non signé ou mal signé", async ({
    request,
  }) => {
    const event = stripeEvent(
      "invoice.paid",
      invoiceObject({
        id: "in_e2e_pirate",
        customer,
        subscription: sub,
        orgId,
        reason: "subscription_create",
        lines: [{ product: "prod_e2e_pro", amount: 3900 }],
      }),
    );
    const none = await request.post("/api/stripe/webhook", {
      data: JSON.stringify(event),
    });
    expect(none.status()).toBe(400);
    const forged = signed(event, "whsec_faux_secret");
    const bad = await request.post("/api/stripe/webhook", {
      data: forged.payload,
      headers: {
        "content-type": "application/json",
        "stripe-signature": forged.header,
      },
    });
    expect(bad.status()).toBe(400);
    expect((await billingState(zoe)).balance).toBe(30);
  });

  test("souscription : abonnement enregistré et 400 crédits, une seule fois par facture", async ({
    request,
    page,
  }) => {
    const created = await send(
      request,
      stripeEvent(
        "customer.subscription.created",
        subscriptionObject({
          id: sub,
          customer,
          orgId,
          product: "prod_e2e_pro",
        }),
      ),
    );
    expect(created.status()).toBe(200);

    const paid = stripeEvent(
      "invoice.paid",
      invoiceObject({
        id: `in_e2e_1_${sub}`,
        customer,
        subscription: sub,
        orgId,
        reason: "subscription_create",
        lines: [{ product: "prod_e2e_pro", amount: 3900 }],
      }),
    );
    expect((await send(request, paid)).status()).toBe(200);
    // Stripe renvoie parfois le même événement : il n'est traité qu'une fois.
    const again = await send(request, paid);
    expect(await again.json()).toMatchObject({ outcome: "duplicate" });

    expect(await billingState(zoe)).toMatchObject({
      balance: 430,
      plan: "e2e-stripe-pro",
      status: "active",
      access_mode: "subscription",
    });

    await loginAndWait(page, "zoe");
    await page.goto("/abonnement");
    await expect(page.getByTestId("solde-credits")).toHaveText("430");
    await expect(page.getByTestId("abonnement-actuel")).toContainText(
      "E2E Pro",
    );
    await expect(page.getByTestId("abonnement-actuel")).toContainText("Actif");
    await expect(page.getByTestId("historique-credits")).toContainText(
      "Crédits de l'abonnement",
    );
    await expect(
      page.getByRole("button", { name: "Gérer mon abonnement" }),
    ).toBeVisible();
  });

  test("renouvellement : report plafonné à 800 crédits, l'excédent expire", async ({
    request,
  }) => {
    const renewal = stripeEvent(
      "invoice.paid",
      invoiceObject({
        id: `in_e2e_2_${sub}`,
        customer,
        subscription: sub,
        orgId,
        reason: "subscription_cycle",
        lines: [{ product: "prod_e2e_pro", amount: 3900 }],
      }),
    );
    expect((await send(request, renewal)).status()).toBe(200);
    expect((await billingState(zoe)).balance).toBe(800);
  });

  test("paiement échoué puis changement d'offre et résiliation", async ({
    request,
    page,
  }) => {
    const base = Math.floor(Date.now() / 1000);
    await send(
      request,
      stripeEvent(
        "invoice.payment_failed",
        invoiceObject({
          id: `in_e2e_3_${sub}`,
          customer,
          subscription: sub,
          orgId,
          reason: "subscription_cycle",
          lines: [{ product: "prod_e2e_pro", amount: 3900 }],
        }),
        base + 1,
      ),
    );
    await send(
      request,
      stripeEvent(
        "customer.subscription.updated",
        subscriptionObject({
          id: sub,
          customer,
          orgId,
          product: "prod_e2e_pro",
          status: "past_due",
        }),
        base + 2,
      ),
    );
    await loginAndWait(page, "zoe");
    await page.goto("/abonnement");
    await expect(page.getByTestId("abonnement-actuel")).toContainText(
      "Paiement en retard",
    );
    await expect(page.getByTestId("abonnement-actuel")).toContainText(
      "Le dernier paiement a échoué",
    );

    // Passage à l'offre inférieure en fin de période, puis résiliation programmée.
    await send(
      request,
      stripeEvent(
        "customer.subscription.updated",
        subscriptionObject({
          id: sub,
          customer,
          orgId,
          product: "prod_e2e_essentiel",
          cancelAt: base + 86400 * 20,
        }),
        base + 3,
      ),
    );
    // Un événement plus ancien arrivé en retard ne doit pas revenir en arrière.
    await send(
      request,
      stripeEvent(
        "customer.subscription.updated",
        subscriptionObject({
          id: sub,
          customer,
          orgId,
          product: "prod_e2e_pro",
          status: "past_due",
        }),
        base + 2,
      ),
    );
    expect(await billingState(zoe)).toMatchObject({
      plan: "e2e-stripe-essentiel",
      status: "active",
    });
    await page.reload();
    await expect(page.getByTestId("fin-abonnement")).toContainText(
      "Résiliation programmée",
    );

    await send(
      request,
      stripeEvent(
        "customer.subscription.deleted",
        subscriptionObject({
          id: sub,
          customer,
          orgId,
          product: "prod_e2e_essentiel",
          status: "canceled",
        }),
        base + 4,
      ),
    );
    expect(await billingState(zoe)).toMatchObject({
      status: "canceled",
      access_mode: "none",
      balance: 800,
    });
    await page.reload();
    await expect(page.getByTestId("abonnement-actuel")).toContainText(
      "Aucune offre",
    );
    await expect(page.getByTestId("solde-credits")).toHaveText("800");
  });

  test("hausse d'offre en cours de mois : la différence de crédits est ajoutée", async ({
    request,
  }) => {
    const yannCustomer = `cus_e2e_yann_${Date.now()}`;
    const yannOrg = await setStripeCustomer(yann, yannCustomer);
    const ySub = `sub_e2e_y_${Date.now()}`;
    await send(
      request,
      stripeEvent(
        "customer.subscription.created",
        subscriptionObject({
          id: ySub,
          customer: yannCustomer,
          orgId: yannOrg,
          product: "prod_e2e_essentiel",
        }),
      ),
    );
    await send(
      request,
      stripeEvent(
        "invoice.paid",
        invoiceObject({
          id: `in_e2e_y1_${ySub}`,
          customer: yannCustomer,
          subscription: ySub,
          orgId: yannOrg,
          reason: "subscription_create",
          lines: [{ product: "prod_e2e_essentiel", amount: 1900 }],
        }),
      ),
    );
    expect((await billingState(yann)).balance).toBe(150);
    await send(
      request,
      stripeEvent(
        "invoice.paid",
        invoiceObject({
          id: `in_e2e_y2_${ySub}`,
          customer: yannCustomer,
          subscription: ySub,
          orgId: yannOrg,
          reason: "subscription_update",
          lines: [
            { product: "prod_e2e_essentiel", amount: -950, proration: true },
            { product: "prod_e2e_pro", amount: 1950, proration: true },
          ],
        }),
      ),
    );
    expect((await billingState(yann)).balance).toBe(400);
  });

  test("un événement visant l'entreprise d'un autre client est rejeté", async ({
    request,
  }) => {
    const before = await billingState(yann);
    // Client Stripe de Zoé, mais métadonnées pointant vers l'entreprise de Yann.
    const yannOrg = await setStripeCustomer(
      yann,
      `cus_e2e_yann_bis_${Date.now()}`,
    );
    const res = await send(
      request,
      stripeEvent(
        "invoice.paid",
        invoiceObject({
          id: `in_e2e_attaque_${Date.now()}`,
          customer,
          subscription: sub,
          orgId: yannOrg,
          reason: "subscription_cycle",
          lines: [{ product: "prod_e2e_pro", amount: 3900 }],
        }),
      ),
    );
    expect(res.status()).toBe(500);
    expect((await billingState(yann)).balance).toBe(before.balance);
    expect((await billingState(zoe)).balance).toBe(800);
  });
});
