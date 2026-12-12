import { expect, test } from "@playwright/test";
import { emailOf, loginAndWait } from "./helpers";
import { generatorState, grantCredits, latestPostId, sql } from "./supabase-admin";

/**
 * Générateur IA avec le fournisseur FACTICE déclaré (E2E_FAKE_AI=1) : vérifie les crédits,
 * le double envoi, le remboursement et l'isolation. Les vrais appels à Claude sont testés
 * séparément sur le site en ligne (live-ai.spec.ts).
 */
test.describe.serial("Générateur de contenus", () => {
  const gaston = emailOf("gaston");

  test("5 idées sont générées et 2 crédits débités", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/idees");
    await expect(page.getByTestId("cout-generation")).toContainText("Coût : 2 crédits");
    await expect(page.getByTestId("cout-generation")).toContainText("Solde : 7");

    await page.getByLabel("Réseau").selectOption("instagram");
    await page.getByLabel("Thème ou actualité (facultatif)").fill("Galette des rois");
    await page.getByRole("button", { name: "Proposer 5 idées" }).click();
    await expect(page.getByRole("button", { name: /Rédaction en cours/ })).toBeDisabled();

    await expect(page.getByText("5 nouvelles idées sont prêtes.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("idee")).toHaveCount(5);
    await expect(page.getByTestId("cout-generation")).toContainText("Solde : 5");

    const s = await generatorState(gaston);
    expect(s).toMatchObject({ balance: 5, reserved: 0, generations: 1, captures: 1 });
  });

  test("un double envoi du formulaire n'est payé qu'une fois", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/idees");
    // Deux envois immédiats avec la même clé, comme un double clic avant que le bouton ne se bloque.
    await page.getByTestId("form-idees").evaluate((form: HTMLFormElement) => {
      form.requestSubmit();
      form.requestSubmit();
    });
    await expect(page.getByText("5 nouvelles idées sont prêtes.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("idee")).toHaveCount(10);

    const s = await generatorState(gaston);
    expect(s).toMatchObject({ balance: 3, generations: 2, captures: 2 });
  });

  test("une panne du service rembourse les crédits", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/idees");
    await page.getByLabel("Thème ou actualité (facultatif)").fill("Test [échec]");
    await page.getByRole("button", { name: "Proposer 5 idées" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Vos crédits n'ont pas été débités" })).toBeVisible({
      timeout: 20_000,
    });

    const s = await generatorState(gaston);
    expect(s).toMatchObject({ balance: 3, reserved: 0, generations: 3, failed: 1, releases: 1 });
  });

  test("une idée devient une publication modifiable puis finalisée", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/idees");
    await page.getByTestId("idee").first().getByRole("link", { name: "Rédiger cette idée" }).click();
    await expect(page).toHaveURL(/\/redaction\?idee=/);
    await expect(page.getByLabel("Sujet de la publication")).toHaveValue(/Idée test/);
    await expect(page.getByTestId("cout-generation")).toContainText("Coût : 3 crédits");

    await page.getByRole("button", { name: "Rédiger la publication" }).click();
    await page.waitForURL(/\/redaction\/[0-9a-f-]{36}\?nouveau=1/, { timeout: 20_000 });
    await expect(page.getByText("Votre publication est rédigée")).toBeVisible();

    // Choix d'une autre accroche : l'aperçu suit.
    const hooks = page.getByRole("group", { name: "Accroches proposées" }).getByRole("radio");
    await expect(hooks).toHaveCount(3);
    await hooks.nth(1).check();
    const chosen = await page.getByLabel("Accroche (première ligne)").inputValue();
    await expect(page.getByTestId("apercu")).toContainText(chosen);
    await expect(page.getByTestId("compteur")).toContainText("/ 2 200 caractères");

    await page.getByLabel("Hashtags").fill("#lyon patisserie #lyon");
    await page.getByRole("button", { name: "Marquer comme finalisée" }).click();
    await expect(page.getByText("Publication finalisée et enregistrée.")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("statut-publication")).toHaveText("Finalisée");
    await expect(page.getByLabel("Hashtags")).toHaveValue("#lyon #patisserie");

    const s = await generatorState(gaston);
    // 7 − 2 (idées) − 2 (idées) − 3 (publication) = 0 ; l'échec a été remboursé.
    expect(s).toMatchObject({ balance: 0, reserved: 0, captures: 3 });

    await page.goto("/bibliotheque?statut=final");
    await expect(page.getByTestId("liste-publications").getByRole("listitem")).toHaveCount(1);
    await page.goto("/idees");
    await expect(page.getByText("Déjà rédigée")).toBeVisible();
  });

  test("sans crédits suffisants, la génération est bloquée", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/redaction");
    await expect(page.getByTestId("cout-generation")).toContainText("crédits insuffisants");
    await expect(page.getByRole("button", { name: "Rédiger la publication" })).toBeDisabled();
  });

  test("la case « Créer aussi une image » rédige le texte puis crée l'image, payée une seule fois", async ({ page }) => {
    await grantCredits(gaston, 11, "e2e-image-publication");
    // Les tests précédents viennent de lancer plusieurs demandes : on les vieillit pour ne pas
    // déclencher la limite anti-abus (5 demandes par minute), testée ailleurs.
    await sql(`update public.ai_generations set created_at = created_at - interval '2 minutes'
      where organization_id = (select o.id from public.organizations o join auth.users u on u.id = o.created_by
        where u.email = '${gaston}')`);
    await loginAndWait(page, "gaston");
    await page.goto("/redaction");
    await expect(page.getByTestId("option-image")).toContainText("(+8 crédits)");
    await page.getByLabel("Sujet de la publication").fill("Nouvelle bûche de Noël au chocolat");
    await page.getByTestId("option-image").getByRole("checkbox").check();
    await page.getByRole("button", { name: "Rédiger la publication" }).click();
    await page.waitForURL(/\/redaction\/[0-9a-f-]{36}\?nouveau=1&image=1/, { timeout: 20_000 });
    await expect(page.getByText("Son image est en cours de création")).toBeVisible();
    await expect(page.getByTestId("image-apercu")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("image-publication")).toContainText("Générée par IA");
    await expect(page.getByRole("link", { name: "Ajouter mon logo ou un texte" })).toHaveAttribute("href", /\/studio-photo\/nouveau\?photo=/);

    const id = await latestPostId(gaston);
    const [row] = await sql<{ image_prompt: string | null; image_asset_id: string | null; ai_generated: boolean; op: string }>(`
      select p.image_prompt, p.image_asset_id, m.ai_generated, g.operation_key as op
      from public.posts p join public.media_assets m on m.id = p.image_asset_id
      join public.ai_generations g on g.id = m.generation_id where p.id = '${id}'`);
    expect(row).toMatchObject({ ai_generated: true, op: "image.generate" });
    expect(row!.image_prompt).toContain("description de test");

    // 11 − 3 (texte) − 8 (image) = 0. Recharger la page ne relance pas une image payante.
    const before = await generatorState(gaston);
    expect(before).toMatchObject({ balance: 0, reserved: 0 });
    await page.reload();
    await expect(page.getByTestId("image-apercu")).toBeVisible();
    await expect(page.getByTestId("bouton-image")).toBeDisabled();
    const after = await generatorState(gaston);
    expect(after.generations).toBe(before.generations);
  });

  test("calendrier : objectif de rythme, planification d'une publication, puis « publiée »", async ({ page }) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    await loginAndWait(page, "gaston");
    await page.goto("/calendrier");
    await expect(page.getByTestId("semaine-compte")).toHaveText("0");

    await page.getByLabel("Mon objectif :").selectOption("3");
    await page.getByTestId("form-objectif").getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Objectif enregistré : 3 publications par semaine.")).toBeVisible();
    await expect(page.getByTestId("semaine-compte")).toHaveText("0 sur 3");

    // Une publication non datée se planifie depuis « À planifier ».
    const todo = page.getByTestId("a-planifier").getByRole("listitem");
    const count = await todo.count();
    expect(count).toBeGreaterThan(0);
    const title = (await todo.first().getByRole("link").textContent())!.trim();
    await todo.first().getByLabel("Date de publication prévue").fill(today);
    await todo.first().getByRole("button", { name: "Planifier" }).click();
    await expect(page.getByText("Publication planifiée.")).toBeVisible();
    await expect(page.getByTestId("a-planifier").getByRole("listitem")).toHaveCount(count - 1);
    const cell = page.getByTestId("grille-mois").locator(`[data-day="${today}"]`);
    await expect(cell.getByTestId("calendrier-publication")).toContainText(title);
    await expect(page.getByTestId("semaine-compte")).toHaveText("1 sur 3");

    // Sur la page de la publication : « Je l'ai publiée ».
    await cell.getByTestId("calendrier-publication").first().click();
    await expect(page.getByTestId("planification")).toContainText("Prévue le");
    await page.getByRole("button", { name: "Je l'ai publiée" }).click();
    await expect(page.getByText("Bravo, publication marquée comme publiée !")).toBeVisible();
    await expect(page.getByTestId("planification")).toContainText("Publiée le");

    await page.goto("/calendrier");
    await expect(cell.getByLabel("Publiée")).toBeVisible();
    await expect(page.getByTestId("semaine")).toContainText("1 déjà publiée");
    await page.goto("/tableau-de-bord");
    await expect(page.getByTestId("semaine-compte")).toHaveText("1 sur 3");
  });

  test("calendrier : le « + » d'un jour ouvre la rédaction avec la date", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/redaction?date=2030-05-17");
    await expect(page.getByTestId("date-prevue")).toContainText("Vendredi 17 mai");
    await expect(page.locator('input[name="scheduled_date"]')).toHaveValue("2030-05-17");
    await page.goto("/redaction?date=2030-02-30");
    await expect(page.getByTestId("date-prevue")).toHaveCount(0);
  });

  test("« Brio, planifie mon mois » place des idées datées, puis une idée devient une publication planifiée", async ({ page }) => {
    await grantCredits(gaston, 8, "e2e-plan-mois");
    await sql(`update public.ai_generations set created_at = created_at - interval '2 minutes'
      where organization_id = (select o.id from public.organizations o join auth.users u on u.id = o.created_by
        where u.email = '${gaston}')`);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
    const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
    const param = `${next.y}-${String(next.m).padStart(2, "0")}`;
    const daysInMonth = new Date(Date.UTC(next.y, next.m, 0)).getUTCDate();
    const expected = Math.max(2, Math.min(20, Math.round((3 * daysInMonth) / 7))); // objectif : 3 par semaine

    await loginAndWait(page, "gaston");
    await page.goto(`/calendrier?mois=${param}`);
    await expect(page.getByTestId("form-plan")).toContainText(`${expected} publications`);
    await expect(page.getByTestId("cout-plan")).toContainText("Coût : 5 crédits");
    await page.getByLabel("Vos temps forts du mois (facultatif)").fill("Portes ouvertes le samedi 9");
    await page.getByTestId("form-plan").getByRole("button", { name: /^Planifier/ }).click();
    await expect(page.getByText(`${expected} publications prévues dans votre calendrier`)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("grille-mois").getByTestId("calendrier-idee")).toHaveCount(expected);
    const s1 = await generatorState(gaston);
    expect(s1).toMatchObject({ balance: 3, reserved: 0 });

    // Rédiger la première idée prévue : la publication garde la date du calendrier.
    const chip = page.getByTestId("grille-mois").getByTestId("calendrier-idee").first();
    const day = await chip.locator("xpath=ancestor::*[@data-day][1]").getAttribute("data-day");
    await chip.click();
    await expect(page).toHaveURL(new RegExp(`/redaction\\?idee=[0-9a-f-]{36}&date=${day}`));
    await expect(page.getByTestId("date-prevue")).toBeVisible();
    await expect(page.getByLabel("Sujet de la publication")).toHaveValue(/Plan test 1/);
    await page.getByRole("button", { name: "Rédiger la publication" }).click();
    await page.waitForURL(/\/redaction\/[0-9a-f-]{36}\?nouveau=1/, { timeout: 20_000 });
    await expect(page.getByTestId("planification")).toContainText("Prévue le");

    await page.goto(`/calendrier?mois=${param}`);
    const cell = page.getByTestId("grille-mois").locator(`[data-day="${day}"]`);
    await expect(cell.getByTestId("calendrier-publication")).toHaveCount(1);
    await expect(page.getByTestId("grille-mois").getByTestId("calendrier-idee")).toHaveCount(expected - 1);
    expect(await generatorState(gaston)).toMatchObject({ balance: 0, reserved: 0 });
  });

  test("une autre entreprise ne peut pas ouvrir la publication", async ({ page }) => {
    const id = await latestPostId(gaston);
    expect(id).toBeTruthy();
    await loginAndWait(page, "novice");
    await page.goto(`/redaction/${id}`);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    await expect(page.getByTestId("editeur-publication")).toHaveCount(0);
    await page.goto("/bibliotheque");
    await expect(page.getByText("Votre bibliothèque est vide")).toBeVisible();
  });
});
