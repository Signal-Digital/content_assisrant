import path from "node:path";
import { expect, test } from "@playwright/test";
import { accessToken, emailOf, loginAndWait } from "./helpers";
import { mediaOf, projectsOf } from "./supabase-admin";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://vmaezubwrctcxmeznfgb.supabase.co";
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SECRET = process.env.SUPABASE_SECRET_KEY ?? "";
const fixture = (name: string) => path.join(__dirname, "fixtures", name);

/** Télécharge un fichier stocké (clé serveur) pour inspecter son contenu réel. */
async function storedBytes(p: string): Promise<Buffer> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/photos/${p}`, {
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` },
  });
  expect(res.ok, `lecture de ${p}`).toBeTruthy();
  return Buffer.from(await res.arrayBuffer());
}

test.describe.serial("Studio photo", () => {
  test.setTimeout(90_000);
  const pauline = emailOf("pauline");

  test("Pauline importe une photo JPEG et une photo HEIC d'iPhone", async ({ page }) => {
    await loginAndWait(page, "pauline");
    // Logo, pour le placer ensuite sur le visuel.
    await page.goto("/entreprise");
    await page.waitForLoadState("networkidle"); // page interactive avant de choisir le fichier
    await page.locator("#logo-file").setInputFiles(fixture("logo.png"));
    await expect(page.getByText("Logo enregistré.")).toBeVisible({ timeout: 20_000 });

    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Aucune photo importée")).toBeVisible();
    await page.getByTestId("import-photos").setInputFiles([fixture("photo-paysage.jpg"), fixture("photo-iphone.heic")]);
    await expect(page.getByText("2 photos importées.")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("liste-photos").getByRole("listitem")).toHaveCount(2);

    const media = await mediaOf(pauline);
    expect(media).toHaveLength(2);
    const heic = media.find((m) => m.original_filename === "photo-iphone.heic")!;
    expect(heic).toMatchObject({ mime_type: "image/jpeg", width: 1500, height: 1000, origin: "upload" });
    const jpg = media.find((m) => m.original_filename === "photo-paysage.jpg")!;
    expect(jpg).toMatchObject({ width: 3000, height: 2000 });

    // Les métadonnées (dont la position GPS) ne sont pas conservées.
    const bytes = await storedBytes(jpg.storage_path);
    expect(bytes.subarray(0, 2).toString("hex")).toBe("ffd8");
    expect(bytes.includes(Buffer.from("Exif\0\0"))).toBe(false);
    expect(bytes.includes(Buffer.from("TestCam"))).toBe(false);
  });

  test("un fichier qui n'est pas une photo est refusé", async ({ page }) => {
    await loginAndWait(page, "pauline");
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("import-photos").setInputFiles({ name: "document.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
    await expect(page.getByRole("alert").filter({ hasText: "n'est pas une photo prise en charge" })).toBeVisible();
    expect(await mediaOf(pauline)).toHaveLength(2);
  });

  test("Pauline crée un visuel vertical avec gabarit, texte et logo", async ({ page }) => {
    await loginAndWait(page, "pauline");
    await page.goto("/studio-photo");
    await page
      .getByTestId("liste-photos")
      .getByRole("listitem")
      .filter({ hasText: "photo-paysage.jpg" })
      .getByRole("link", { name: "Créer un visuel" })
      .click();
    await expect(page.getByRole("heading", { name: "Nouveau visuel" })).toBeVisible();
    await expect(page.getByTestId("apercu-visuel")).toBeVisible({ timeout: 20_000 });

    await page.getByRole("radio", { name: "Vertical 9:16" }).click();
    await page.getByRole("button", { name: /Annonce/ }).click();
    await page.getByLabel("Texte sur l'image").fill("Bouquets de saison — livraison offerte");
    await expect(page.getByLabel("Afficher mon logo")).toBeChecked();
    await page.getByRole("button", { name: "Amélioration automatique" }).click();
    await expect(page.getByText("Amélioration automatique appliquée")).toBeVisible();
    await page.getByLabel("Nom du visuel").fill("Bouquets de saison");

    // L'aperçu est bien dessiné : bandeau couleur principale (#7a1f3d) en bas de l'image.
    const pixel = await page.getByTestId("apercu-visuel").evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext("2d")!.getImageData(5, c.height - 5, 1, 1).data;
      return [d[0], d[1], d[2]];
    });
    expect(pixel[0]!).toBeGreaterThan(pixel[2]! + 40);

    await page.getByRole("button", { name: "Enregistrer le visuel" }).click();
    await expect(page.getByText("Visuel enregistré dans votre studio.")).toBeVisible({ timeout: 30_000 });
    await page.waitForURL(/\/studio-photo\/[0-9a-f-]{36}$/);

    const [project] = await projectsOf(pauline);
    expect(project).toMatchObject({ aspect_ratio: "9:16", title: "Bouquets de saison", template_key: "annonce" });
    const media = await mediaOf(pauline);
    const output = media.find((m) => m.id === project!.output_asset_id)!;
    const source = media.find((m) => m.original_filename === "photo-paysage.jpg")!;
    expect(output).toMatchObject({ origin: "edit", width: 1080, height: 1920, parent_asset_id: source.id });
    // La photo d'origine est intacte.
    expect(source.deleted_at).toBeNull();
  });

  test("le visuel se rouvre, se modifie et remplace l'ancien rendu", async ({ page }) => {
    await loginAndWait(page, "pauline");
    await page.goto("/studio-photo");
    await expect(page.getByTestId("liste-visuels").getByRole("listitem")).toHaveCount(1);
    await page.getByTestId("liste-visuels").getByRole("link", { name: "Modifier" }).click();
    await expect(page.getByRole("heading", { name: "Modifier le visuel" })).toBeVisible();
    await expect(page.getByLabel("Texte sur l'image")).toHaveValue("Bouquets de saison — livraison offerte");
    await expect(page.getByRole("radio", { name: "Vertical 9:16" })).toHaveAttribute("aria-checked", "true");

    const before = (await projectsOf(pauline))[0]!;
    await page.getByRole("radio", { name: "Carré 1:1" }).click();
    await page.getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(page.getByText("Visuel enregistré dans votre studio.")).toBeVisible({ timeout: 30_000 });

    const after = await projectsOf(pauline);
    expect(after).toHaveLength(1);
    const media = await mediaOf(pauline);
    expect(media.find((m) => m.id === after[0]!.output_asset_id)).toMatchObject({ width: 1080, height: 1080 });
    expect(media.find((m) => m.id === before.output_asset_id)!.deleted_at).not.toBeNull();
  });

  test("une autre entreprise n'accède ni au visuel ni aux fichiers", async ({ page, request }) => {
    const [project] = await projectsOf(pauline);
    const media = await mediaOf(pauline);
    const photo = media.find((m) => m.origin === "upload")!;

    await loginAndWait(page, "novice");
    await page.goto(`/studio-photo/${project!.id}`);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    await page.goto(`/studio-photo/nouveau?photo=${photo.id}`);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    await page.goto("/studio-photo");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Aucune photo importée")).toBeVisible();

    const token = await accessToken(page);
    const headers = { apikey: PUBLISHABLE, Authorization: `Bearer ${token}` };
    const file = await request.get(`${SUPABASE_URL}/storage/v1/object/authenticated/photos/${photo.storage_path}`, { headers });
    expect(file.ok()).toBeFalsy();
    const upload = await request.post(`${SUPABASE_URL}/storage/v1/object/photos/${photo.organization_id}/intrus.jpg`, {
      headers: { ...headers, "Content-Type": "image/jpeg" },
      data: Buffer.from([0xff, 0xd8, 0xff]),
    });
    expect(upload.ok()).toBeFalsy();
  });
});
