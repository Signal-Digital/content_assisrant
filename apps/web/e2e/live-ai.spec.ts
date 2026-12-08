import path from "node:path";
import { expect, test } from "@playwright/test";
import { emailOf, loginAndWait } from "./helpers";
import { generatorState, sql } from "./supabase-admin";

/**
 * VRAIS appels à Claude sur le site en ligne (coût réel, quelques centimes).
 * Lancement : pnpm test:e2e:live. Affiche les jetons et le coût mesurés.
 */
test.describe.serial("Générateur en ligne (Claude réel)", () => {
  test.setTimeout(180_000);
  const gaston = emailOf("gaston");

  async function lastGeneration() {
    const rows = await sql<Record<string, unknown>>(`
      select g.operation_key, g.status, g.provider, g.model, g.input_tokens, g.output_tokens,
        g.cache_read_tokens, g.cache_creation_tokens, g.cost_usd_estimated, g.latency_ms, g.error_code, g.error_message
      from public.ai_generations g join public.organizations o on o.id = g.organization_id
      join auth.users u on u.id = o.created_by where u.email = '${gaston}' order by g.created_at desc limit 1`);
    console.log("Génération mesurée :", JSON.stringify(rows[0]));
    return rows[0]!;
  }

  test("Claude propose 5 idées réelles", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/idees");
    await page.getByLabel("Réseau").selectOption("instagram");
    await page.getByLabel("Thème ou actualité (facultatif)").fill("La galette des rois en janvier");
    await page.getByRole("button", { name: "Proposer 5 idées" }).click();
    await expect(page.getByText("nouvelles idées sont prêtes.")).toBeVisible({ timeout: 150_000 });

    const g = await lastGeneration();
    expect(g).toMatchObject({ status: "succeeded", provider: "anthropic" });
    await expect(page.getByTestId("idee")).toHaveCount(5);
    await expect(page.getByText("Idée test")).toHaveCount(0);
    expect((await generatorState(gaston)).balance).toBe(5);
  });

  test("Claude rédige une publication complète", async ({ page }) => {
    await loginAndWait(page, "gaston");
    await page.goto("/idees");
    await page.getByTestId("idee").first().getByRole("link", { name: "Rédiger cette idée" }).click();
    await page.getByRole("button", { name: "Rédiger la publication" }).click();
    await page.waitForURL(/\/redaction\/[0-9a-f-]{36}/, { timeout: 150_000 });

    const g = await lastGeneration();
    expect(g).toMatchObject({ status: "succeeded", provider: "anthropic" });
    await expect(page.getByRole("group", { name: "Accroches proposées" }).getByRole("radio")).toHaveCount(3);
    expect((await page.getByLabel("Texte").inputValue()).length).toBeGreaterThan(100);
    console.log("Aperçu :\n" + (await page.getByTestId("apercu").innerText()));
    expect((await generatorState(gaston)).balance).toBe(2);
  });
});

/**
 * VRAIS appels à fal.ai sur le site en ligne (coût réel : environ 0,18 $ au total).
 * Inès dispose de 20 crédits : création (8) + détourage (2) + retouche (8) + résolution (1) = 19.
 */
test.describe.serial("Studio photo IA en ligne (fal.ai réel)", () => {
  test.setTimeout(180_000);
  const ines = emailOf("ines");
  const card = (page: import("@playwright/test").Page, text: string) =>
    page.getByTestId("liste-photos").getByRole("listitem").filter({ hasText: text });

  async function lastImageGeneration() {
    const rows = await sql<Record<string, unknown>>(`
      select g.operation_key, g.status, g.provider, g.model, g.cost_usd_estimated, g.credits_charged, g.latency_ms,
        g.error_code, g.error_message, m.width, m.height, m.mime_type, m.size_bytes, m.storage_path
      from public.ai_generations g join public.organizations o on o.id = g.organization_id
      join auth.users u on u.id = o.created_by
      left join public.media_assets m on m.generation_id = g.id
      where u.email = '${ines}' order by g.created_at desc limit 1`);
    console.log("Génération mesurée :", JSON.stringify(rows[0]));
    return rows[0]!;
  }

  async function runTool(page: import("@playwright/test").Page, photo: string, button: string, done: string, instruction?: string) {
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await card(page, photo).first().getByRole("button", { name: "Outils IA" }).click();
    if (instruction) await page.getByLabel("Décrivez la modification souhaitée").fill(instruction);
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByText(done)).toBeVisible({ timeout: 150_000 });
  }

  test("création d'une image à partir d'une description", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Créer avec l'IA" }).click();
    const panel = page.getByTestId("creer-ia");
    await panel.getByLabel("Décrivez l'image souhaitée").fill("Un bouquet de pivoines roses dans un vase en verre, sur une table en bois clair");
    await panel.getByLabel("Format").selectOption("4:5");
    await panel.getByRole("button", { name: "Créer l'image" }).click();
    await expect(page.getByText("Image créée : elle a été ajoutée à vos photos.")).toBeVisible({ timeout: 150_000 });
    expect(await lastImageGeneration()).toMatchObject({ status: "succeeded", provider: "fal", credits_charged: 8 });
  });

  test("détourage de l'image créée (fond transparent)", async ({ page }) => {
    await loginAndWait(page, "ines");
    await runTool(page, "Image créée par IA", "Détourer la photo", "Photo détourée : elle a été ajoutée");
    const g = await lastImageGeneration();
    expect(g).toMatchObject({ status: "succeeded", provider: "fal", mime_type: "image/png", credits_charged: 2 });
  });

  test("retouche par instruction", async ({ page }) => {
    await loginAndWait(page, "ines");
    await runTool(page, "Image créée par IA", "Retoucher la photo", "Photo retouchée : elle a été ajoutée",
      "remplacer le fond par un mur en briques blanches");
    expect(await lastImageGeneration()).toMatchObject({ status: "succeeded", provider: "fal", credits_charged: 8 });
  });

  test("amélioration de la résolution d'une petite photo", async ({ page }) => {
    await loginAndWait(page, "ines");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("import-photos").setInputFiles(path.join(__dirname, "fixtures", "photo-petite.jpg"));
    await expect(page.getByText("Photo importée.")).toBeVisible({ timeout: 45_000 });
    await runTool(page, "photo-petite.jpg", "Améliorer la résolution", "Résolution améliorée");
    const g = await lastImageGeneration();
    expect(g).toMatchObject({ status: "succeeded", provider: "fal", credits_charged: 1 });
    expect(Number(g.width)).toBeGreaterThan(1200);
    expect((await generatorState(ines)).balance).toBe(1);
  });
});

/**
 * Studio vidéo en ligne : montage et export dans le navigateur, VRAIE transcription fal.ai
 * (ElevenLabs Scribe, ≈ 0,002 $ pour cette vidéo de 11 s).
 */
test.describe.serial("Studio vidéo en ligne (transcription réelle)", () => {
  test.setTimeout(240_000);
  const victor = emailOf("victor");

  test("sous-titres réels en français puis export MP4", async ({ page }) => {
    await loginAndWait(page, "victor");
    await page.goto("/studio-video");
    await page.getByRole("button", { name: "Nouvelle vidéo" }).click();
    await page.waitForURL(/\/studio-video\/[0-9a-f-]{36}$/);
    await page.waitForLoadState("networkidle");
    await page.getByTestId("import-videos").setInputFiles(path.join(__dirname, "fixtures", "video-voix.mp4"));
    await expect(page.getByText("Vidéo ajoutée.")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Créer les sous-titres automatiquement" }).click();
    await expect(page.getByText(/sous-titres créés : relisez-les/)).toBeVisible({ timeout: 120_000 });

    const cues = await page.getByTestId("liste-sous-titres").getByRole("textbox").evaluateAll((els) =>
      els.map((e) => (e as HTMLInputElement).value),
    );
    console.log("Sous-titres reçus :", JSON.stringify(cues));
    expect(cues.join(" ").toLowerCase()).toContain("boulangerie");
    const rows = await sql<Record<string, unknown>>(`
      select g.status, g.provider, g.model, g.cost_usd_estimated, g.credits_charged, g.latency_ms
      from public.ai_generations g join public.organizations o on o.id = g.organization_id
      join auth.users u on u.id = o.created_by where u.email = '${victor}' order by g.created_at desc limit 1`);
    console.log("Transcription mesurée :", JSON.stringify(rows[0]));
    expect(rows[0]).toMatchObject({ status: "succeeded", provider: "fal", credits_charged: 1 });

    await page.getByLabel("Nom de la vidéo").fill("Test en ligne");
    await page.getByRole("button", { name: "Créer la vidéo" }).click();
    await expect(page.getByText("Vidéo créée et enregistrée dans votre studio.")).toBeVisible({ timeout: 180_000 });
    expect((await generatorState(victor)).balance).toBe(2);
  });
});
