import { defineConfig, devices } from "@playwright/test";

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
    ? [{ name: "en-ligne", use: { ...devices["Desktop Chrome"] }, testMatch: /live-ai\.spec\.ts/ }]
    : [
        { name: "ordinateur", use: { ...devices["Desktop Chrome"] }, testIgnore: /(mobile|live-ai)\.spec\.ts/ },
        { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
      ],
  webServer: LIVE_URL ? undefined : {
    command: `pnpm start -p ${PORT}`,
    // Fournisseur IA factice déclaré (aucun appel payant) : voir src/lib/ai.ts.
    env: { ...(process.env as Record<string, string>), E2E_FAKE_AI: "1" },
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
