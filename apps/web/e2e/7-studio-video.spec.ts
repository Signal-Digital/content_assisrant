import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { accessToken, emailOf, loginAndWait } from "./helpers";
import { generatorState, videoAssetsOf, videoProjectsOf } from "./supabase-admin";

/**
 * Studio vidéo : montage et export MP4 réalisés dans le navigateur (WebCodecs),
 * sous-titres avec le fournisseur de transcription FACTICE déclaré (E2E_FAKE_AI=1).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://jnerbgkqutlhcxgcdoqh.supabase.co";
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const SECRET = process.env.SUPABASE_SECRET_KEY ?? "";
const fixture = (name: string) => path.join(__dirname, "fixtures", name);
const clips = (page: Page) => page.getByTestId("liste-clips").getByTestId("clip");

async function openProject(page: Page) {
  await page.goto("/studio-video");
  await page.getByTestId("liste-videos").getByRole("link", { name: "Ouvrir" }).first().click();
  await expect(page.getByRole("heading", { name: "Montage vidéo" })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

/** Un pixel non noir au centre de l'aperçu : l'image du clip est bien dessinée. */
async function previewHasImage(page: Page) {
  return page.getByTestId("apercu-video").evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
    return d[0]! + d[1]! + d[2]! > 60;
  });
}

test.describe.serial("Studio vidéo", () => {
  test.setTimeout(180_000);
  const victor = emailOf("victor");

  test("Victor crée un projet, ajoute deux vidéos, les découpe et les réordonne", async ({ page }) => {
    await loginAndWait(page, "victor");
    await page.goto("/studio-video");
    await expect(page.getByText("Aucune vidéo pour l'instant")).toBeVisible();
    await page.getByRole("button", { name: "Nouvelle vidéo" }).click();
    await page.waitForURL(/\/studio-video\/[0-9a-f-]{36}$/);
    await page.waitForLoadState("networkidle");

    // Un fichier qui n'est pas une vidéo est refusé.
    await page.getByTestId("import-videos").setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
    await expect(page.getByText("n'est pas une vidéo prise en charge")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("import-videos").setInputFiles([fixture("video-paysage.mp4"), fixture("video-voix.mp4")]);
    await expect(page.getByText("2 vidéos ajoutées.")).toBeVisible({ timeout: 30_000 });
    await expect(clips(page)).toHaveCount(2);
    await expect(clips(page).first()).toContainText("video-paysage.mp4");
    await expect.poll(() => previewHasImage(page), { timeout: 15_000 }).toBe(true);

    // Découpe : le premier clip s'arrête à 2,0 s (20 pas de 0,1 s depuis 6,0 s, puis 20 de plus).
    const fin = clips(page).first().getByLabel("Fin");
    await fin.focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowLeft");
    await expect(clips(page).first()).toContainText("0:02,0");

    // La vidéo avec la voix passe en premier.
    await page.getByRole("button", { name: "Monter le clip 2" }).click();
    await expect(clips(page).first()).toContainText("video-voix.mp4");

    await page.getByLabel("Texte affiché au début (facultatif)").fill("Nouveauté de la semaine");
    await page.getByLabel("Nom de la vidéo").fill("Galette aux pommes");
    await page.getByRole("button", { name: "Enregistrer le projet" }).click();
    await expect(page.getByText("Projet enregistré.")).toBeVisible();

    const [project] = await videoProjectsOf(victor);
    expect(project).toMatchObject({ title: "Galette aux pommes", aspect_ratio: "9:16" });
    expect(project!.edit_state.clips).toHaveLength(2);
    expect(project!.edit_state.clips[1]).toMatchObject({ trimStart: 0, trimEnd: 2 });

    // Les fichiers sont gardés sur l'appareil : le projet se rouvre sans les resélectionner.
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(clips(page)).toHaveCount(2);
    await expect(page.getByText("Fichier absent de cet appareil")).toHaveCount(0);
  });

  test("sous-titres automatiques : coût affiché, débit d'un crédit, correction", async ({ page }) => {
    const before = (await generatorState(victor)).balance;
    await loginAndWait(page, "victor");
    await openProject(page);

    // Nouvel appareil (navigateur vierge) : les fichiers sont à resélectionner.
    await expect(page.getByText("Fichier absent de cet appareil")).toHaveCount(2);
    for (const [i, name] of [[0, "video-voix.mp4"], [1, "video-paysage.mp4"]] as const) {
      await clips(page).nth(i).locator('input[type="file"]').setInputFiles(fixture(name));
    }
    await expect(page.getByText("Fichier absent de cet appareil")).toHaveCount(0);

    await expect(page.getByTestId("cout-sous-titres")).toContainText(`1 crédit (1 min) · Solde : ${before}`);
    await page.getByRole("button", { name: "Créer les sous-titres automatiquement" }).click();
    await expect(page.getByText(/sous-titres créés : relisez-les/)).toBeVisible({ timeout: 60_000 });
    const list = page.getByTestId("liste-sous-titres");
    await expect(list.getByRole("listitem").first()).toBeVisible();
    await page.getByLabel("Sous-titre 1", { exact: true }).fill("Bonjour et bienvenue !");
    await page.getByRole("radio", { name: "Encadré couleur" }).click();
    await page.getByRole("button", { name: "Enregistrer le projet" }).click();
    await expect(page.getByText("Projet enregistré.")).toBeVisible();

    const state = await generatorState(victor);
    expect(state).toMatchObject({ balance: before - 1, reserved: 0 });
    const [project] = await videoProjectsOf(victor);
    expect(project!.edit_state.subtitles.enabled).toBe(true);
    expect(project!.edit_state.subtitles.cues[0]!.text).toBe("Bonjour et bienvenue !");

    // Changer le montage signale que les sous-titres sont peut-être décalés.
    await page.getByRole("button", { name: "Couper le son du clip 2" }).click();
    await expect(page.getByText("Le montage a changé depuis la création des sous-titres")).toBeVisible();
    await page.getByRole("button", { name: "Rétablir le son du clip 2" }).click();
    await expect(page.getByText("Le montage a changé depuis la création des sous-titres")).toHaveCount(0);
  });

  test("Victor crée la vidéo MP4 : fichier valide, enregistré dans son studio", async ({ page }) => {
    await loginAndWait(page, "victor");
    await openProject(page);
    for (const [i, name] of [[0, "video-voix.mp4"], [1, "video-paysage.mp4"]] as const) {
      await clips(page).nth(i).locator('input[type="file"]').setInputFiles(fixture(name));
    }
    await page.getByRole("button", { name: "Créer la vidéo" }).click();
    await expect(page.getByTestId("export-en-cours")).toBeVisible();
    await expect(page.getByText("Vidéo créée et enregistrée dans votre studio.")).toBeVisible({ timeout: 150_000 });
    await expect(page.getByTestId("resultat-video").getByRole("link", { name: "Télécharger le MP4" })).toBeVisible();

    const [asset] = await videoAssetsOf(victor);
    expect(asset).toMatchObject({ width: 1080, height: 1920 });
    expect(asset!.duration_seconds).toBeCloseTo(12.77, 1); // 10,77 s + 2 s
    expect(asset!.size_bytes).toBeLessThan(50 * 1024 * 1024);
    const [project] = await videoProjectsOf(victor);
    expect(project!.output_asset_id).toBe(asset!.id);

    // Le fichier stocké est un vrai MP4 lisible partout (H.264 + AAC).
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/videos/${asset!.storage_path}`, {
      headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` },
    });
    expect(res.ok).toBeTruthy();
    const file = path.join(mkdtempSync(path.join(tmpdir(), "brio-")), "video.mp4");
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    const probe = JSON.parse(
      execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height:format=duration", "-of", "json", file]).toString(),
    ) as { streams: { codec_name: string; width?: number }[]; format: { duration: string } };
    expect(probe.streams.map((s) => s.codec_name).sort()).toEqual(["aac", "h264"]);
    expect(Number(probe.format.duration)).toBeCloseTo(12.77, 0);

    await page.goto("/studio-video");
    const card = page.getByTestId("liste-videos").getByRole("listitem").first();
    await expect(card).toContainText("Galette aux pommes");
    await expect(card).toContainText("vidéo créée");
    await expect(card.getByRole("img")).toBeVisible();
  });

  test("une autre entreprise n'accède ni au projet ni à la vidéo", async ({ page, request }) => {
    const [project] = await videoProjectsOf(victor);
    const [asset] = await videoAssetsOf(victor);
    await loginAndWait(page, "novice");
    await page.goto(`/studio-video/${project!.id}`);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    await page.goto("/studio-video");
    await expect(page.getByText("Aucune vidéo pour l'instant")).toBeVisible();

    const token = await accessToken(page);
    const headers = { apikey: PUBLISHABLE, Authorization: `Bearer ${token}` };
    const file = await request.get(`${SUPABASE_URL}/storage/v1/object/authenticated/videos/${asset!.storage_path}`, { headers });
    expect(file.ok()).toBeFalsy();
    const upload = await request.post(`${SUPABASE_URL}/storage/v1/object/videos/${project!.organization_id}/intrus.mp4`, {
      headers: { ...headers, "Content-Type": "video/mp4" },
      data: Buffer.from([0, 0, 0, 24]),
    });
    expect(upload.ok()).toBeFalsy();
  });
  test("le fond flou fonctionne aussi sans filtre de toile (comme Safari sur iPhone)", async ({ page }) => {
    // Safari ignore ctx.filter : on le neutralise pour reproduire l'iPhone.
    await page.addInitScript(() => {
      Object.defineProperty(CanvasRenderingContext2D.prototype, "filter", { configurable: true, get: () => "none", set: () => undefined });
    });
    await loginAndWait(page, "victor");
    await page.goto("/studio-video");
    await page.getByRole("button", { name: "Nouvelle vidéo" }).click();
    await page.waitForURL(/\/studio-video\/[0-9a-f-]{36}$/);
    await page.waitForLoadState("networkidle");
    await page.getByTestId("import-videos").setInputFiles(fixture("video-paysage.mp4"));
    await expect(clips(page)).toHaveCount(1, { timeout: 30_000 });
    await expect.poll(() => previewHasImage(page), { timeout: 15_000 }).toBe(true);
    // Bande du haut (hors de l'image entière) : fond présent, assombri et lisse (flou).
    const band = await page.getByTestId("apercu-video").evaluate((c: HTMLCanvasElement) => {
      const ctx = c.getContext("2d")!;
      const y = Math.floor(c.height * 0.08);
      const d = ctx.getImageData(0, y, c.width, 1).data;
      let sum = 0, jump = 0;
      for (let x = 0; x < c.width; x++) {
        const v = d[x * 4]! + d[x * 4 + 1]! + d[x * 4 + 2]!;
        sum += v;
        if (x > 0) jump = Math.max(jump, Math.abs(v - (d[(x - 1) * 4]! + d[(x - 1) * 4 + 1]! + d[(x - 1) * 4 + 2]!)));
      }
      return { mean: sum / c.width, jump };
    });
    expect(band.mean).toBeGreaterThan(15);
    expect(band.jump).toBeLessThan(40);
    await page.getByTestId("apercu-video").screenshot({ path: "test-results/fond-flou-safari.png" });
  });
});
