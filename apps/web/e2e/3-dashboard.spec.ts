import { expect, test } from "@playwright/test";
import { loginAndWait } from "./helpers";

test.describe("Tableau de bord", () => {
  test("un nouveau compte voit des états vides pédagogiques", async ({ page }) => {
    await loginAndWait(page, "novice");
    await expect(page).toHaveURL(/\/tableau-de-bord/);

    await expect(page.getByTestId("stat-credits")).toContainText("0");
    await expect(page.getByTestId("stat-credits")).toContainText("Aucune offre active pour le moment");
    await expect(page.getByTestId("stat-abonnement")).toContainText("Aucune offre");
    await expect(page.getByTestId("stat-idees")).toContainText("Aucune idée pour l'instant");

    const steps = page.getByTestId("premiers-pas");
    await expect(steps).toContainText("Vos premiers pas");
    await expect(steps.getByRole("link", { name: "Trouver vos premières idées de publications" })).toBeVisible();

    await expect(page.getByTestId("consommation")).toContainText("Aucun crédit utilisé ces 30 derniers jours");
    await expect(page.getByTestId("idees-recommandees")).toContainText("Pas encore d'idée");
    await expect(page.getByTestId("dernieres-creations")).toContainText("Aucune publication pour l'instant");
    await page.getByTestId("dernieres-creations").getByRole("link", { name: "Rédiger une publication" }).click();
    await expect(page).toHaveURL(/\/redaction/);
  });

  test("les données réelles de l'entreprise s'affichent", async ({ page }) => {
    await loginAndWait(page, "claire");
    await expect(page).toHaveURL(/\/tableau-de-bord/);

    // 50 attribués − 2 × 3 consommés − 3 réservés = 41 disponibles
    await expect(page.getByTestId("stat-credits")).toContainText("41");
    await expect(page.getByTestId("stat-credits")).toContainText("3 en cours d'utilisation");
    await expect(page.getByTestId("stat-abonnement")).toContainText("Offre E2E");
    await expect(page.getByTestId("stat-abonnement")).toContainText("Actif");
    await expect(page.getByTestId("stat-abonnement")).toContainText("Renouvellement le 15 janvier 2027");
    await expect(page.getByTestId("stat-idees")).toContainText("2");
    await expect(page.getByTestId("stat-publications")).toContainText("1 brouillon en cours");
    await expect(page.getByTestId("premiers-pas")).toHaveCount(0);

    // Graphique : 6 crédits consommés aujourd'hui, détail accessible en tableau
    const chart = page.getByTestId("consommation");
    await expect(chart).toContainText("6 crédits utilisés");
    await chart.getByText("Afficher le détail jour par jour").click();
    await expect(chart.getByRole("table")).toContainText("6");

    // Idée favorite en premier
    const ideas = page.getByTestId("idees-recommandees").getByRole("listitem");
    await expect(ideas.first()).toContainText("Trois conseils d'entretien");
    await expect(ideas.first()).toContainText("Carrousel");

    const posts = page.getByTestId("dernieres-creations");
    await expect(posts).toContainText("Nouvelle collection d'hiver");
    await expect(posts).toContainText("Finalisée");
    await expect(posts).toContainText("Brouillon");
  });

  test("une autre entreprise ne voit rien des données de Claire", async ({ page }) => {
    await loginAndWait(page, "novice");
    await expect(page.getByText("Nouvelle collection d'hiver")).toHaveCount(0);
    await expect(page.getByTestId("stat-credits")).not.toContainText("41");
  });
});
