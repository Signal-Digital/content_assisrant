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
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
