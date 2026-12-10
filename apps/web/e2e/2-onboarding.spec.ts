import path from "node:path";
import { expect, test } from "@playwright/test";
import { accessToken, login, loginAndWait } from "./helpers";
import { orgOf } from "./supabase-admin";
import { emailOf } from "./helpers";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://jnerbgkqutlhcxgcdoqh.supabase.co";
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

test.describe.serial("Accueil et profil entreprise", () => {
  test("Alice complète l'assistant d'accueil en 4 étapes", async ({ page }) => {
    await login(page, "alice");
    await expect(page).toHaveURL(/\/bienvenue/);
    await expect(page.getByText("Étape 1 sur 4")).toBeVisible();

    // Étape 1 — le nom est prérempli depuis l'inscription
    await expect(page.getByLabel("Nom de l'entreprise")).toHaveValue("Boulangerie Alice");
    await page.getByLabel("Secteur d'activité").fill("Boulangerie, pâtisserie");
    await page.getByLabel("Ville ou zone d'activité").fill("Lyon 3e");
    await page.getByLabel(/Présentez votre entreprise/).fill("Boulangerie artisanale depuis 1998, pain au levain et viennoiseries maison.");
    await page.getByRole("button", { name: "Continuer" }).click();

    // Étape 2
    await expect(page.getByText("Étape 2 sur 4")).toBeVisible();
    await page.getByLabel("Vos produits et services").fill("Pains au levain\nViennoiseries\nGâteaux de fête sur commande");
    await page.getByLabel("Votre clientèle").fill("Familles et actifs du quartier, 25-60 ans.");
    await page.getByLabel("Attirer de nouveaux clients").check();
    await page.getByLabel("Fidéliser mes clients").check();
    await page.getByRole("button", { name: "Continuer" }).click();

    // Étape 3
    await expect(page.getByText("Étape 3 sur 4")).toBeVisible();
    await page.getByLabel(/Chaleureux et proche/).check();
    await page.getByLabel("Précisions (facultatif)").fill("Tutoyer les clients.");
    await page.getByLabel("Instagram").check();
    await page.getByLabel("TikTok").check();
    await page.getByLabel(/Je ne souhaite pas apparaître face caméra/).check();
    await page.getByRole("button", { name: "Continuer" }).click();

    // Étape 4 — logo + couleurs
    await expect(page.getByText("Étape 4 sur 4")).toBeVisible();
    await page.locator("#logo-file").setInputFiles(path.join(__dirname, "fixtures/logo.png"));
    await expect(page.getByText("Logo enregistré.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("img", { name: "Logo de l'entreprise" })).toBeVisible();
    await page.locator("#color_primary").fill("#7a3e1d");
    await page.getByRole("button", { name: "Terminer" }).click();

    await expect(page).toHaveURL(/\/tableau-de-bord/);
    await expect(page.getByText("Votre profil est prêt. Bienvenue !")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Bonjour Alice/ })).toBeVisible();

    const org = await orgOf(emailOf("alice"));
    expect(org.logo_path).toMatch(new RegExp(`^${org.id}/logo-.+\\.png$`));
  });

  test("un logo trop lourd ou au mauvais format est refusé", async ({ page }) => {
    await loginAndWait(page, "alice");
    await page.goto("/entreprise");
    await page.locator("#logo-file").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.alloc(3 * 1024 * 1024) });
    await expect(page.getByText("Image trop lourde : 2 Mo maximum.")).toBeVisible();
    await page.locator("#logo-file").setInputFiles({ name: "logo.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
    await expect(page.getByText(/Format non accepté/)).toBeVisible();
  });

  test("Alice modifie son profil depuis la page Profil entreprise", async ({ page }) => {
    await login(page, "alice");
    await expect(page).toHaveURL(/\/tableau-de-bord/);
    await page.goto("/entreprise");
    await expect(page.getByLabel("Secteur d'activité")).toHaveValue("Boulangerie, pâtisserie");
    await expect(page.getByLabel("Fidéliser mes clients")).toBeChecked();
    await expect(page.getByLabel("TikTok")).toBeChecked();
    await expect(page.getByLabel(/Je ne souhaite pas apparaître face caméra/)).toBeChecked();
    expect((await orgOf(emailOf("alice"))).no_face_camera).toBe(true);
    await expect(page.locator("#color_primary")).toHaveValue("#7a3e1d");

    await page.getByLabel("Ville ou zone d'activité").fill("Lyon et Villeurbanne");
    await page.locator("#entreprise").getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Modifications enregistrées.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Ville ou zone d'activité")).toHaveValue("Lyon et Villeurbanne");

    // Validation serveur : champ obligatoire vidé
    await page.getByLabel("Nom de l'entreprise").fill("");
    await page.locator("#entreprise").getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Indiquez le nom de votre entreprise.")).toBeVisible();
  });

  test("Bruno ne peut accéder ni au profil ni au logo d'Alice (API Supabase réelle)", async ({ page, request }) => {
    const alice = await orgOf(emailOf("alice"));
    await login(page, "bruno");
    await expect(page).toHaveURL(/\/bienvenue/);
    const token = await accessToken(page);
    const headers = { apikey: PUBLISHABLE, Authorization: `Bearer ${token}` };

    const profiles = await request.get(`${SUPABASE_URL}/rest/v1/brand_profiles?select=organization_id,business_name`, { headers });
    expect(profiles.ok()).toBeTruthy();
    const rows = (await profiles.json()) as { business_name: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.business_name).toBe("Garage Bruno");

    const update = await request.patch(`${SUPABASE_URL}/rest/v1/brand_profiles?organization_id=eq.${alice.id}`, {
      headers: { ...headers, "Content-Type": "application/json", Prefer: "return=representation" },
      data: { sector: "Piraté" },
    });
    expect(await update.json()).toEqual([]);

    const logo = await request.get(`${SUPABASE_URL}/storage/v1/object/authenticated/brand/${alice.logo_path}`, { headers });
    expect(logo.ok()).toBeFalsy();

    const upload = await request.post(`${SUPABASE_URL}/storage/v1/object/brand/${alice.id}/logo-pirate.png`, {
      headers: { ...headers, "Content-Type": "image/png" },
      data: Buffer.from("x"),
    });
    expect(upload.ok()).toBeFalsy();
  });

  test("Alice change son mot de passe puis se reconnecte", async ({ page }) => {
    await login(page, "alice");
    await expect(page).toHaveURL(/\/tableau-de-bord/);
    await page.goto("/parametres");

    await page.getByLabel("Mot de passe actuel").fill("Faux123456");
    await page.getByLabel("Nouveau mot de passe").fill("NouveauMdp2026");
    await page.getByLabel("Confirmation").fill("NouveauMdp2026");
    await page.getByRole("button", { name: "Modifier le mot de passe" }).click();
    await expect(page.getByText("Mot de passe actuel incorrect.")).toBeVisible();

    // Les champs mot de passe sont vidés après une erreur (sécurité) : on ressaisit tout.
    await page.getByLabel("Mot de passe actuel").fill("Testeur2026");
    await page.getByLabel("Nouveau mot de passe").fill("NouveauMdp2026");
    await page.getByLabel("Confirmation").fill("NouveauMdp2026");
    await page.getByRole("button", { name: "Modifier le mot de passe" }).click();
    await expect(page.getByText("Votre mot de passe a été modifié.")).toBeVisible();

    await page.getByRole("button", { name: "Se déconnecter" }).last().click();
    await expect(page).toHaveURL(/\/connexion/);
    await login(page, "alice", "NouveauMdp2026");
    await expect(page).toHaveURL(/\/tableau-de-bord/);
  });

  test("Alice supprime son logo puis se déconnecte via le menu", async ({ page }) => {
    await loginAndWait(page, "alice", "NouveauMdp2026");
    await page.goto("/entreprise");
    await page.getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("Logo supprimé.")).toBeVisible();
    expect((await orgOf(emailOf("alice"))).logo_path).toBeNull();

    await page.getByRole("button", { name: "Menu du compte" }).click();
    await page.getByRole("menuitem", { name: "Se déconnecter" }).click();
    await expect(page).toHaveURL(/\/connexion/);
    await page.goto("/tableau-de-bord");
    await expect(page).toHaveURL(/\/connexion/);
  });
});
