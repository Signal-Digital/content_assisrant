import { expect, test } from "@playwright/test";
import { emailOf, login, waitForCaptcha } from "./helpers";

test.describe("Authentification", () => {
  test("une page protégée redirige vers la connexion en mémorisant la destination", async ({ page }) => {
    await page.goto("/entreprise");
    await expect(page).toHaveURL(/\/connexion\?next=%2Fentreprise/);
    await expect(page.getByRole("heading", { name: "Connexion" })).toBeVisible();
  });

  test("l'inscription valide les champs en français", async ({ page }) => {
    await page.goto("/inscription");
    await page.getByLabel("Mot de passe", { exact: true }).fill("court");
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Indiquez votre nom.")).toBeVisible();
    await expect(page.getByText("Indiquez le nom de votre entreprise.")).toBeVisible();
    await expect(page.getByText("Adresse e-mail requise.")).toBeVisible();
    await expect(page.getByText("Le mot de passe doit contenir au moins 8 caractères.")).toBeVisible();
    await expect(page.getByText("Vous devez accepter les conditions d'utilisation.")).toBeVisible();
  });

  test("un mauvais mot de passe affiche un message clair", async ({ page }) => {
    await login(page, "alice", "MauvaisMotDePasse1");
    await expect(page.getByText("Adresse e-mail ou mot de passe incorrect.")).toBeVisible();
    await expect(page.getByLabel("Adresse e-mail")).toHaveValue(emailOf("alice"));
  });

  test("le mot de passe oublié ne révèle pas si le compte existe", async ({ page }) => {
    await page.goto("/mot-de-passe-oublie");
    await page.getByLabel("Adresse e-mail").fill("inconnu@e2e.content-assistant.test");
    await waitForCaptcha(page);
    await page.getByRole("button", { name: "Recevoir le lien" }).click();
    await expect(page.getByText(/Si un compte existe avec cette adresse/)).toBeVisible();
  });

  test("une redirection vers un site externe est neutralisée", async ({ page }) => {
    await page.goto("/connexion?next=https://pirate.example");
    await page.getByLabel("Adresse e-mail").fill(emailOf("bruno"));
    await page.getByLabel("Mot de passe", { exact: true }).fill("Testeur2026");
    await waitForCaptcha(page);
    await page.getByRole("button", { name: "Se connecter" }).click();
    // Bruno n'a pas fait l'accueil : il arrive sur l'assistant, jamais sur le site externe.
    await expect(page).toHaveURL(/localhost:3100\/bienvenue/);
  });

  test("un utilisateur connecté n'accède plus à la page de connexion", async ({ page }) => {
    await login(page, "bruno");
    await expect(page).toHaveURL(/\/bienvenue/);
    await page.goto("/connexion");
    await expect(page).toHaveURL(/\/bienvenue|\/tableau-de-bord/);
  });

  test("anti-robot : le widget Turnstile protège les formulaires publics et Supabase exige son jeton", async ({ page, request }) => {
    for (const path of ["/connexion", "/inscription", "/mot-de-passe-oublie"]) {
      await page.goto(path);
      await expect(page.getByTestId("turnstile")).toBeVisible();
      await waitForCaptcha(page);
      // Le jeton vient bien du vrai widget Cloudflare (cadre servi par challenges.cloudflare.com).
      expect(page.frames().some((f) => f.url().startsWith("https://challenges.cloudflare.com/"))).toBe(true);
    }
    // Sans jeton, Supabase refuse la connexion, même avec le bon mot de passe.
    const res = await request.post(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "" },
      data: { email: emailOf("alice"), password: "Testeur2026" },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error_code).toBe("captcha_failed");
  });
});
