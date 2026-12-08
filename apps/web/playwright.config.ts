import { defineConfig, devices } from "@playwright/test";
import { E2E_CRON_SECRET, E2E_WEBHOOK_SECRET } from "./e2e/stripe-events";

/**
 * Tests de bout en bout contre le projet Supabase de RECETTE (jamais la production).
 * Les comptes de test sont créés puis supprimés automatiquement (e2e/supabase-admin.ts).
 * Prérequis : SUPABASE_ACCESS_TOKEN (jeton sbp_…) et apps/web/.env.local renseigné.
 */
// Variables publiques (URL et clé publique Supabase) pour les appels directs à l'API.
try {
  process.loadEnvFile(".env.local");
} catch {}

const PORT = 3100;
/** Site en ligne à tester (vrais appels à Claude) : E2E_BASE_URL=https://… pnpm test:e2e:live */
const LIVE_URL = process.env.E2E_BASE_URL;
// Sécurité : l'application testée en local ne doit jamais être branchée sur la base du site en ligne.
if (!LIVE_URL && process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("vmaezubwrctcxmeznfgb")) {
  throw new Error("Sécurité : .env.local pointe vers la base du site en ligne. Les tests utilisent « brio-tests ».");
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 60_000,
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: LIVE_URL ?? `http://localhost:${PORT}`,
    locale: "fr-FR",
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: LIVE_URL
    ? [{ name: "en-ligne", use: { ...devices["Desktop Chrome"] }, testMatch: /live-(ai|stripe)\.spec\.ts/ }]
    : [
        { name: "ordinateur", use: { ...devices["Desktop Chrome"] }, testIgnore: /(mobile|live-ai|live-stripe)\.spec\.ts/ },
        { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
      ],
  webServer: LIVE_URL ? undefined : {
    command: `pnpm start -p ${PORT}`,
    // Fournisseur IA factice déclaré (aucun appel payant) : voir src/lib/ai.ts.
    // Webhooks Stripe : événements signés localement avec ce secret de test (aucun appel à Stripe).
    env: { ...(process.env as Record<string, string>), E2E_FAKE_AI: "1", STRIPE_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET, CRON_SECRET: E2E_CRON_SECRET },
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
