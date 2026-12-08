import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("parcours sur mobile : connexion, assistant d'accueil et menu", async ({ page }) => {
  await login(page, "mobile");
  await expect(page).toHaveURL(/\/bienvenue/);
  await expect(page.getByText("Étape 1 sur 4")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "pas de défilement horizontal").toBeLessThanOrEqual(0);

  for (let i = 1; i <= 3; i++) await page.getByRole("button", { name: "Continuer" }).click().then(() => page.waitForURL(`**/bienvenue?etape=${i + 1}`));
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page).toHaveURL(/\/tableau-de-bord/);

  await page.getByRole("button", { name: "Afficher ou masquer le menu" }).click();
  await page.getByRole("link", { name: "Profil entreprise" }).click();
  await expect(page).toHaveURL(/\/entreprise/);
  await expect(page.getByLabel("Nom de l'entreprise")).toHaveValue("Fleurs Mona");
});
