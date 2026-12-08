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
