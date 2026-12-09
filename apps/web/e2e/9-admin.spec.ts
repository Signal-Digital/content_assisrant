import { expect, test, type Page } from "@playwright/test";
import { emailOf, loginAndWait } from "./helpers";
import { auditOf, orgState, sql } from "./supabase-admin";
import { nextTotpWindow, totp } from "./totp";

/**
 * Administration : double authentification RÉELLE (Supabase Auth, code TOTP calculé
 * comme le ferait une application d'authentification), puis gestion d'une entreprise.
 */
let secret = "";

/**
 * Envoie le code TOTP. Le proxy réseau de l'environnement de test change parfois
 * d'adresse IP entre deux requêtes (Supabase répond alors « mfa_ip_address_mismatch ») :
 * on renvoie un nouveau code dans ce cas précis, jamais pour un code refusé.
 */
async function submitCode(page: Page) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.getByLabel(/Code à 6 chiffres/).fill(totp(secret));
    await page.getByRole("button", { name: "Valider" }).click();
    const mismatch = page
      .getByRole("alert")
      .filter({ hasText: "changé d'adresse" });
    await Promise.race([
      page.waitForURL(/\/admin$/, { timeout: 30_000 }),
      mismatch.waitFor({ timeout: 30_000 }),
    ]).catch(() => {});
    if (/\/admin$/.test(page.url())) return;
    if (!(await mismatch.isVisible())) break;
  }
  await expect(page).toHaveURL(/\/admin$/);
}

async function openAdmin(page: Page) {
  await loginAndWait(page, "ada");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/securite/);
  if (!secret) {
    await page
      .getByRole("button", { name: "Activer la double authentification" })
      .click();
    secret = (await page.getByTestId("mfa-secret").textContent())!.trim();
  } else {
    await expect(
      page.getByText(
        "Pour accéder à l'administration, confirmez votre identité.",
      ),
    ).toBeVisible();
    await nextTotpWindow(); // un code déjà utilisé est refusé
  }
  await submitCode(page);
}

test.describe.serial("Administration", () => {
  test.setTimeout(120_000);
  const cyril = emailOf("cyril");

  test("un client n'a pas accès à l'administration", async ({ page }) => {
    await loginAndWait(page, "cyril");
    await expect(
      page.getByRole("link", { name: "Administration" }),
    ).toHaveCount(0);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/tableau-de-bord/);
    await page.goto("/admin/entreprises");
    await expect(page).toHaveURL(/\/tableau-de-bord/);
  });

  test("l'administratrice doit activer la double authentification ; un mauvais code est refusé", async ({
    page,
  }) => {
    await loginAndWait(page, "ada");
    await page.getByRole("link", { name: "Administration" }).click();
    await expect(page).toHaveURL(/\/admin\/securite/);
    await page.goto("/admin/entreprises");
    await expect(page).toHaveURL(/\/admin\/securite/);

    await page
      .getByRole("button", { name: "Activer la double authentification" })
      .click();
    await expect(
      page.getByAltText("QR code de la double authentification"),
    ).toBeVisible();
    secret = (await page.getByTestId("mfa-secret").textContent())!.trim();
    await page.getByLabel(/Code à 6 chiffres/).fill("000000");
    await page.getByRole("button", { name: "Valider" }).click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: /Code incorrect|changé d'adresse/ }),
    ).toBeVisible({ timeout: 20_000 });

    await submitCode(page);
    await expect(page.getByTestId("kpi-mrr")).toBeVisible();
    // Les spécifications RGPD (10) tournent après : ici, la ligne existe dans tous les cas.
    await expect(page.getByTestId("derniere-purge")).toContainText("Vidage automatique de la corbeille");
    await expect(page.getByTestId("kpi-clients")).toBeVisible();
  });

  test("à la connexion suivante, le code est redemandé", async ({ page }) => {
    await openAdmin(page);
    await expect(page.getByTestId("kpi-cout-ia")).toContainText("$");
  });

  test("gérer une entreprise : crédits, accompagnement, suspension, journal", async ({
    page,
  }) => {
    const before = await orgState(cyril);
    await openAdmin(page);
    await page.getByRole("link", { name: "Entreprises" }).click();
    await page
      .getByRole("searchbox", { name: "Rechercher une entreprise" })
      .or(page.getByLabel("Rechercher une entreprise"))
      .fill(cyril);
    await page.getByRole("button", { name: "Rechercher" }).click();
    await page
      .getByTestId("liste-entreprises")
      .getByRole("link", { name: "Crêperie Cyril" })
      .click();
    await expect(page.getByTestId("admin-solde")).toContainText(
      String(before.balance),
    );
    await expect(page.getByTestId("membres")).toContainText(cyril);

    // Geste commercial
    const credits = page.getByTestId("form-credits");
    await credits.getByLabel("Crédits").fill("25");
    await credits.getByLabel("Motif").fill("Geste commercial e2e");
    await credits.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByTestId("admin-ok")).toContainText("+25 crédits");
    expect((await orgState(cyril)).balance).toBe(before.balance + 25);

    // Retrait impossible au-delà du solde
    await credits.getByLabel("Crédits").fill("-100000");
    await credits.getByLabel("Motif").fill("Erreur volontaire");
    await credits.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByTestId("admin-erreur")).toContainText(
      "ne peut pas devenir négatif",
    );

    // Accompagnement
    await page
      .getByTestId("form-accompagnement")
      .getByRole("button", { name: "Attribuer l'accès" })
      .click();
    await expect(page.getByTestId("admin-ok")).toContainText("accompagnement");
    const included = await orgState(cyril);
    expect(included.access_mode).toBe("included");
    expect(included.balance).toBeGreaterThan(before.balance + 25);
    await page
      .getByRole("button", { name: "Terminer l'accompagnement" })
      .click();
    await expect(page.getByTestId("admin-ok")).toContainText("terminé");
    expect((await orgState(cyril)).access_mode).toBe("none");

    // Suspension : motif obligatoire, puis la génération est bloquée pour le client
    await page
      .getByTestId("form-suspension")
      .getByRole("button", { name: "Suspendre" })
      .click();
    await expect(page.getByTestId("admin-erreur")).toContainText("motif");
    await page
      .getByTestId("form-suspension")
      .getByLabel("Motif")
      .fill("Test de suspension");
    await page
      .getByTestId("form-suspension")
      .getByRole("button", { name: "Suspendre" })
      .click();
    await expect(page.getByTestId("entreprise-suspendue")).toContainText(
      "Test de suspension",
    );
    expect((await orgState(cyril)).status).toBe("suspended");

    const client = await page.context().browser()!.newContext();
    const cp = await client.newPage();
    await loginAndWait(cp, "cyril");
    await cp.goto("/idees");
    await cp.getByRole("button", { name: "Proposer 5 idées" }).click();
    await expect(cp.getByText("Votre entreprise n'est pas active")).toBeVisible(
      { timeout: 15_000 },
    );
    await client.close();
    const blocked = await orgState(cyril);
    expect(blocked.status).toBe("suspended");

    await page
      .getByTestId("form-suspension")
      .getByRole("button", { name: "Réactiver" })
      .click();
    await expect(page.getByTestId("admin-ok")).toContainText("réactivée");
    expect((await orgState(cyril)).status).toBe("active");

    const audit = (await auditOf(before.id)).map((a) => a.action);
    expect(audit).toEqual([
      "credits.adjust",
      "subscription.assign_manual",
      "subscription.end_manual",
      "organization.suspend",
      "organization.reactivate",
    ]);
    await page.getByRole("link", { name: "Journal" }).click();
    await expect(page.getByTestId("journal")).toContainText(
      "Geste commercial e2e",
    );
    await expect(page.getByTestId("journal")).toContainText(
      "Entreprise suspendue",
    );
  });

  test("offres, prix des actions et réglages modifiables sans code", async ({
    page,
  }) => {
    await sql(`insert into public.credit_operation_costs (operation_key, label, credits)
      values ('e2e.admin_op', 'Action de test admin', 4) on conflict (operation_key) do update set credits = 4`);
    await openAdmin(page);

    await page.getByRole("link", { name: "Offres" }).click();
    await expect(page.getByTestId("offre-admin-pro")).toContainText("39,00 €");
    const form = page.getByTestId("form-offre-nouvelle");
    const fillPlan = async (cap: string) => {
      await form.getByLabel("Nom").fill("Offre E2E admin");
      await form.getByLabel("Code").fill("e2e-admin-offre");
      await form.getByLabel("Prix mensuel (€, net)").fill("12,5");
      await form.getByLabel("Crédits par mois").fill("90");
      await form.getByLabel("Plafond du solde à la recharge").fill(cap);
    };
    await fillPlan("50");
    await form.getByRole("button", { name: "Créer l'offre" }).click();
    await expect(page.getByTestId("admin-erreur")).toContainText("plafond");
    await fillPlan("180");
    await form.getByRole("button", { name: "Créer l'offre" }).click();
    await expect(page.getByTestId("admin-ok")).toContainText("Offre E2E admin");
    const plan = await sql<{
      price_cents: number;
      monthly_credits: number;
      is_public: boolean;
    }>(
      `select price_cents, monthly_credits, is_public from public.plans where code = 'e2e-admin-offre'`,
    );
    expect(plan[0]).toEqual({
      price_cents: 1250,
      monthly_credits: 90,
      is_public: false,
    });

    await page.getByRole("link", { name: "Coûts et IA" }).click();
    await page.getByLabel("Crédits pour Action de test admin").fill("6");
    await page
      .locator("#op-e2e-admin_op")
      .getByRole("button", { name: "Enregistrer" })
      .click();
    await expect(page.getByTestId("admin-ok")).toContainText(
      "Action de test admin",
    );
    const op = await sql<{ credits: number; is_active: boolean }>(
      `select credits, is_active from public.credit_operation_costs where operation_key = 'e2e.admin_op'`,
    );
    expect(op[0]).toEqual({ credits: 6, is_active: true });
    await expect(page.getByTestId("couts-modeles")).toBeVisible();

    // Réglage enregistré à l'identique (base partagée avec le site : on ne change pas la valeur).
    const bonus = await sql<{ value: number }>(
      `select value from public.platform_settings where key = 'signup_bonus_credits'`,
    );
    await page.getByRole("link", { name: "Réglages" }).click();
    const setting = page.getByTestId("reglage-signup_bonus_credits");
    await expect(setting.getByLabel("Valeur")).toHaveValue(
      String(bonus[0]!.value),
    );
    await setting.getByLabel("Valeur").fill("-3");
    await setting.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByTestId("admin-erreur")).toBeVisible();
    await setting.getByLabel("Valeur").fill(String(bonus[0]!.value));
    await setting.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByTestId("admin-ok")).toContainText("Crédits offerts");
  });

  test("équipe : donner un accès support, qui ne peut que consulter", async ({
    page,
  }) => {
    await openAdmin(page);
    await page.getByRole("link", { name: "Équipe" }).click();
    await page
      .getByTestId("form-role")
      .getByLabel("Adresse e-mail du compte")
      .fill(emailOf("inconnu"));
    await page
      .getByTestId("form-role")
      .getByRole("button", { name: "Enregistrer" })
      .click();
    await expect(page.getByTestId("admin-erreur")).toContainText(
      "Aucun compte",
    );
    await page
      .getByTestId("form-role")
      .getByLabel("Adresse e-mail du compte")
      .fill(emailOf("ada"));
    await page.getByTestId("form-role").getByLabel("Rôle").selectOption("user");
    await page
      .getByTestId("form-role")
      .getByRole("button", { name: "Enregistrer" })
      .click();
    await expect(page.getByTestId("admin-erreur")).toContainText("propre rôle");

    await page
      .getByTestId("form-role")
      .getByLabel("Adresse e-mail du compte")
      .fill(cyril);
    await page
      .getByTestId("form-role")
      .getByLabel("Rôle")
      .selectOption("support");
    await page
      .getByTestId("form-role")
      .getByRole("button", { name: "Enregistrer" })
      .click();
    await expect(page.getByTestId("admin-ok")).toContainText("support");
    await expect(page.getByTestId("equipe")).toContainText(cyril);

    // Le support doit, lui aussi, passer la double authentification avant de voir les données.
    const support = await page.context().browser()!.newContext();
    const sp = await support.newPage();
    await loginAndWait(sp, "cyril");
    await sp.goto("/admin/entreprises");
    await expect(sp).toHaveURL(/\/admin\/securite/);
    await support.close();

    await page
      .getByTestId("form-role")
      .getByLabel("Adresse e-mail du compte")
      .fill(cyril);
    await page.getByTestId("form-role").getByLabel("Rôle").selectOption("user");
    await page
      .getByTestId("form-role")
      .getByRole("button", { name: "Enregistrer" })
      .click();
    await expect(page.getByTestId("admin-ok")).toContainText("retiré");
  });
});
