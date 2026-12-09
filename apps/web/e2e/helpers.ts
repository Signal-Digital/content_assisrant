import { expect, type Page } from "@playwright/test";
import { E2E_DOMAIN, E2E_PASSWORD } from "./supabase-admin";

export const emailOf = (key: string) => `${key}@${E2E_DOMAIN}`;

/**
 * Attend le jeton anti-robot Turnstile (clé de test Cloudflare : toujours validée) avant
 * d'envoyer un formulaire public. Sans widget sur la page, ne fait rien.
 */
export async function waitForCaptcha(page: Page) {
  if ((await page.getByTestId("turnstile").count()) === 0) return;
  await expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue("", { timeout: 20_000 });
}

export async function login(page: Page, key: string, password = E2E_PASSWORD) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(emailOf(key));
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await waitForCaptcha(page);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

/** Connexion qui attend d'avoir quitté la page /connexion (session posée). */
export async function loginAndWait(page: Page, key: string, password = E2E_PASSWORD) {
  await login(page, key, password);
  await page.waitForURL((url) => !url.pathname.startsWith("/connexion"));
}

/** Récupère le jeton d'accès Supabase stocké dans le cookie de session. */
export async function accessToken(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  const parts = cookies
    .filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((c) => c.value);
  expect(parts.length, "cookie de session Supabase").toBeGreaterThan(0);
  let raw = parts.join("");
  if (raw.startsWith("base64-")) raw = Buffer.from(raw.slice(7), "base64url").toString("utf8");
  return JSON.parse(raw).access_token as string;
}
