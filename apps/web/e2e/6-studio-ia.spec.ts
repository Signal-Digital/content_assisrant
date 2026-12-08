import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { emailOf, loginAndWait } from "./helpers";
import { aiImagesOf, generatorState, mediaOf, projectsOf } from "./supabase-admin";

/**
 * Outils IA du Studio photo avec le fournisseur d'images FACTICE déclaré (E2E_FAKE_AI=1) :
 * aucun appel payant. Les appels réels à fal.ai sont testés à part (live-ai.spec.ts).
 */
const fixture = (name: string) => path.join(__dirname, "fixtures", name);
const photoCard = (page: Page, text: string | RegExp) =>
  page.getByTestId("liste-photos").getByRole("listitem").filter({ hasText: text });

test.describe.serial("Studio photo — outils IA", () => {
  test.setTimeout(90_000);
  const ines = emailOf("ines");
  let start = 0;

  test("Inès importe deux photos ; les coûts viennent de la base", async ({ page }) => {
    start = (await generatorState(ines)).balance;
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("import-photos").setInputFiles([fixture("photo-petite.jpg"), fixture("photo-paysage.jpg")]);
    await expect(page.getByText("2 photos importées.")).toBeVisible({ timeout: 45_000 });

    await photoCard(page, "photo-petite.jpg").getByRole("button", { name: "Outils IA" }).click();
    const panel = page.getByTestId("outils-ia");
    await expect(panel.getByText(`Solde : ${start} crédits`)).toBeVisible();
    await expect(panel.getByText("2 crédits")).toBeVisible(); // détourage
    await expect(panel.getByText("8 crédits")).toBeVisible(); // retouche
  });

  test("détourer une photo crée une image PNG marquée « Généré par IA »", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await photoCard(page, "photo-petite.jpg").getByRole("button", { name: "Outils IA" }).click();
    await page.getByRole("button", { name: "Détourer la photo" }).click();
    await expect(page.getByText("Photo détourée : elle a été ajoutée à vos photos.")).toBeVisible({ timeout: 30_000 });

    const card = photoCard(page, "Photo détourée");
    await expect(card).toHaveCount(1);
    await expect(card.getByTestId("badge-ia")).toHaveText(/Généré par IA/);

    const source = (await mediaOf(ines)).find((m) => m.original_filename === "photo-petite.jpg")!;
    const [img] = await aiImagesOf(ines);
    expect(img).toMatchObject({
      mime_type: "image/png",
      width: 1200,
      height: 800,
      parent_asset_id: source.id,
      ai_generated: true,
      operation: "image.remove_background",
      status: "succeeded",
      provider: "test",
      credits_charged: 2,
    });
    expect(img!.cost_usd_estimated).toBeCloseTo(0.018, 5);
    expect((await generatorState(ines)).balance).toBe(start - 2);
  });

  test("« Améliorer la résolution » est refusé sur une grande photo, accepté sur une petite", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");

    await photoCard(page, "photo-paysage.jpg").getByRole("button", { name: "Outils IA" }).click();
    await expect(page.getByText("déjà en haute résolution (3000×2000)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Améliorer la résolution" })).toBeDisabled();
    await page.keyboard.press("Escape");

    await photoCard(page, "photo-petite.jpg").getByRole("button", { name: "Outils IA" }).click();
    await page.getByRole("button", { name: "Améliorer la résolution" }).click();
    await expect(page.getByText("Résolution améliorée : la nouvelle image")).toBeVisible({ timeout: 30_000 });
    expect((await generatorState(ines)).balance).toBe(start - 3);
  });

  test("une retouche qui échoue ne débite aucun crédit", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await photoCard(page, "photo-petite.jpg").getByRole("button", { name: "Outils IA" }).click();
    await page.getByLabel("Décrivez la modification souhaitée").fill("[échec] remplacer le fond");
    await page.getByRole("button", { name: "Retoucher la photo" }).click();
    await expect(page.getByText("Vos crédits n'ont pas été débités.")).toBeVisible({ timeout: 30_000 });

    const state = await generatorState(ines);
    expect(state).toMatchObject({ balance: start - 3, reserved: 0, failed: 1, releases: 1 });
    expect(await aiImagesOf(ines)).toHaveLength(2);
  });

  test("Inès crée une image à partir d'une description puis la retouche", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Créer avec l'IA" }).click();
    const panel = page.getByTestId("creer-ia");
    await panel.getByLabel("Décrivez l'image souhaitée").fill("Un bouquet de pivoines roses sur une table en bois");
    await panel.getByLabel("Format").selectOption("4:5");
    await panel.getByRole("button", { name: "Créer l'image" }).click();
    await expect(page.getByText("Image créée : elle a été ajoutée à vos photos.")).toBeVisible({ timeout: 30_000 });
    await expect(photoCard(page, "Image créée par IA")).toHaveCount(1);

    await photoCard(page, "Image créée par IA").getByRole("button", { name: "Outils IA" }).click();
    await page.getByLabel("Décrivez la modification souhaitée").fill("ajouter quelques pétales sur la table");
    await page.getByRole("button", { name: "Retoucher la photo" }).click();
    await expect(page.getByText("Photo retouchée : elle a été ajoutée à vos photos.")).toBeVisible({ timeout: 30_000 });

    const images = await aiImagesOf(ines);
    expect(images.map((i) => i.operation)).toEqual([
      "image.remove_background",
      "image.upscale",
      "image.generate",
      "image.edit",
    ]);
    expect(images[2]!.parent_asset_id).toBeNull();
    expect(images[3]!.parent_asset_id).toBe(images[2]!.id);
    expect((await generatorState(ines)).balance).toBe(start - 19);
  });

  test("solde insuffisant : les outils payants sont bloqués", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Créer avec l'IA" }).click();
    const panel = page.getByTestId("creer-ia");
    await panel.getByLabel("Décrivez l'image souhaitée").fill("Une vitrine de fleuriste au printemps");
    await expect(panel.getByText("solde insuffisant")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Créer l'image" })).toBeDisabled();
  });

  test("une image détourée devient un visuel, lui aussi marqué « Généré par IA »", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await photoCard(page, "Photo détourée").getByRole("link", { name: "Créer un visuel" }).click();
    await expect(page.getByTestId("apercu-visuel")).toBeVisible({ timeout: 20_000 });

    await page.getByLabel("Nom du visuel").fill("Pivoines détourées");
    await page.getByRole("button", { name: "Enregistrer le visuel" }).click();
    await expect(page.getByText("Visuel enregistré dans votre studio.")).toBeVisible({ timeout: 30_000 });
    await page.goto("/studio-photo");
    await expect(page.getByTestId("liste-visuels").getByTestId("badge-ia")).toHaveCount(1);
    expect(await projectsOf(ines)).toHaveLength(1);
  });
});
