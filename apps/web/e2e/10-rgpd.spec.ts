import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { emailOf, loginAndWait } from "./helpers";
import { orgState, sql } from "./supabase-admin";
import { E2E_CRON_SECRET } from "./stripe-events";

/**
 * RGPD : export des données, vidage automatique de la corbeille, suppression définitive
 * du compte et de l'entreprise (fichiers compris), sur la base de test « brio-tests ».
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://jnerbgkqutlhcxgcdoqh.supabase.co";
const SECRET = process.env.SUPABASE_SECRET_KEY ?? "";
const storage = (p: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}/storage/v1/object/${p}`, {
    ...init,
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, ...(init.headers ?? {}) },
  });
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
  "base64",
);

async function upload(path: string) {
  const res = await storage(`photos/${path}`, { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } });
  expect(res.ok, `envoi de ${path}`).toBeTruthy();
}

test.describe.serial("RGPD", () => {
  test.setTimeout(90_000);
  const rita = emailOf("rita");

  test("Rita télécharge toutes ses données", async ({ page }) => {
    await loginAndWait(page, "rita");
    await page.goto("/parametres");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-donnees").click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^brio-mes-donnees-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(await readFile((await download.path())!, "utf8"));
    expect(data.compte.email).toBe(rita);
    expect(data.compte.full_name).toBe("Rita Morel");
    expect(data.donnees_de_l_entreprise.entreprise.name).toBe("Boulangerie Rita");
    expect(data.donnees_de_l_entreprise.identite_de_marque.business_name).toBe("Fleurs Pauline");
    expect(Array.isArray(data.donnees_de_l_entreprise.historique_des_credits)).toBe(true);
    const requests = await sql<{ n: number }>(
      `select count(*)::int as n from public.data_requests where type = 'export'
       and user_id = (select id from auth.users where email = '${rita}')`,
    );
    expect(requests[0]!.n).toBe(1);
  });

  test("la corbeille se vide seule après 30 jours", async ({ request }) => {
    const { id: org } = await orgState(rita);
    await upload(`${org}/corbeille-ancienne.jpg`);
    await upload(`${org}/thumbs/corbeille-ancienne.jpg`);
    await upload(`${org}/corbeille-recente.jpg`);
    await sql(`insert into public.media_assets (organization_id, storage_path, mime_type, size_bytes, deleted_at, metadata) values
      ('${org}', '${org}/corbeille-ancienne.jpg', 'image/jpeg', 300, now() - interval '31 days',
       '{"thumb_path":"${org}/thumbs/corbeille-ancienne.jpg"}'),
      ('${org}', '${org}/corbeille-recente.jpg', 'image/jpeg', 300, now() - interval '2 days', '{}')`);

    expect((await request.get("/api/cron/purge")).status()).toBe(401);
    expect((await request.get("/api/cron/purge", { headers: { Authorization: "Bearer faux" } })).status()).toBe(401);
    const res = await request.get("/api/cron/purge", { headers: { Authorization: `Bearer ${E2E_CRON_SECRET}` } });
    expect(res.ok()).toBeTruthy();
    expect((await res.json()).media).toBeGreaterThanOrEqual(1);
    const runs = await sql<{ ok: boolean }>(
      `select ok from public.cron_runs where job = 'purge' and ran_at > now() - interval '5 minutes'`,
    );
    expect(runs.some((r) => r.ok), "exécution enregistrée pour l'administration").toBe(true);

    expect((await storage(`photos/${org}/corbeille-ancienne.jpg`)).ok).toBe(false);
    expect((await storage(`photos/${org}/thumbs/corbeille-ancienne.jpg`)).ok).toBe(false);
    expect((await storage(`photos/${org}/corbeille-recente.jpg`)).ok).toBe(true);
    const left = await sql<{ path: string }>(
      `select storage_path as path from public.media_assets where organization_id = '${org}' order by 1`,
    );
    expect(left.map((r) => r.path)).toEqual([`${org}/corbeille-recente.jpg`]);
  });

  test("un compte de l'équipe Brio ne peut pas se supprimer depuis ses paramètres", async ({ page }) => {
    await sql(`update public.profiles set platform_role = 'support'
      where id = (select id from auth.users where email = '${emailOf("pauline")}')`);
    await loginAndWait(page, "pauline");
    await page.goto("/parametres");
    await expect(page.getByTestId("suppression-impossible")).toContainText("équipe Brio");
    await sql(`update public.profiles set platform_role = 'user'
      where id = (select id from auth.users where email = '${emailOf("pauline")}')`);
  });

  test("Rita supprime définitivement son compte et son entreprise", async ({ page }) => {
    const { id: org } = await orgState(rita);
    await loginAndWait(page, "rita");
    await page.goto("/parametres");
    const form = page.getByTestId("form-suppression-compte");
    const submit = form.getByRole("button", { name: "Supprimer définitivement mon compte" });

    await form.getByLabel("Mot de passe", { exact: true }).fill("mauvais-mot-de-passe1");
    await form.getByLabel("Tapez SUPPRIMER pour confirmer").fill("SUPPRIMER");
    await submit.click();
    await expect(form.getByText("Mot de passe incorrect.")).toBeVisible();

    await form.getByLabel("Mot de passe", { exact: true }).fill("Testeur2026");
    await form.getByLabel("Tapez SUPPRIMER pour confirmer").fill("supprim");
    await submit.click();
    await expect(form.getByText("Tapez SUPPRIMER pour confirmer.")).toBeVisible();
    expect((await sql(`select 1 from auth.users where email = '${rita}'`)).length).toBe(1);

    await form.getByLabel("Mot de passe", { exact: true }).fill("Testeur2026");
    await form.getByLabel("Tapez SUPPRIMER pour confirmer").fill("SUPPRIMER");
    await submit.click();
    await expect(page).toHaveURL(/\/compte-supprime$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Votre compte a été supprimé" })).toBeVisible();

    const remaining = await sql<{ users: number; orgs: number; files: number; wallets: number }>(`select
      (select count(*)::int from auth.users where email = '${rita}') as users,
      (select count(*)::int from public.organizations where id = '${org}') as orgs,
      (select count(*)::int from storage.objects where name like '${org}/%') as files,
      (select count(*)::int from public.credit_wallets where organization_id = '${org}') as wallets`);
    expect(remaining[0]).toEqual({ users: 0, orgs: 0, files: 0, wallets: 0 });
    const reg = await sql<{ n: number }>(
      `select count(*)::int as n from public.data_requests where type = 'deletion' and details->>'organization_deleted' = 'true'
       and created_at > now() - interval '5 minutes'`,
    );
    expect(reg[0]!.n).toBeGreaterThanOrEqual(1);

    // La session est fermée : l'application redemande la connexion.
    await page.goto("/tableau-de-bord");
    await expect(page).toHaveURL(/\/connexion/);
  });
});

test("les pages légales sont publiques et liées depuis l'inscription", async ({ page }) => {
  for (const [path, title] of [
    ["/mentions-legales", "Mentions légales"],
    ["/conditions", "Conditions générales d'utilisation et de vente"],
    ["/confidentialite", "Confidentialité et cookies"],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    // Toutes les informations de l'éditeur sont renseignées (config/legal.ts).
    await expect(page.getByTestId("legal-a-completer")).toHaveCount(0);
  }
  await page.goto("/mentions-legales");
  await expect(page.getByText("SIRET : 944 784 891 00011")).toBeVisible();
  await page.goto("/inscription");
  await expect(page.getByRole("link", { name: "conditions générales", exact: true })).toHaveAttribute("href", "/conditions");
  await expect(page.getByRole("link", { name: "politique de confidentialité", exact: true })).toHaveAttribute("href", "/confidentialite");
});

test("référencement : robots.txt, plan du site, aperçu de partage, espaces privés exclus", async ({ page, request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Disallow: /api/");
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/inscription", "/mentions-legales", "/conditions", "/confidentialite"]) expect(sitemap).toContain(`${path}</loc>`);
  expect(sitemap).not.toContain("/tableau-de-bord");

  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  const image = await request.get(new URL(og!).pathname + new URL(og!).search);
  expect(image.headers()["content-type"]).toBe("image/png");
  await page.goto("/verifier-email");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("page d'accueil : tarifs lus dans la base, démo vidéo, exemple réel, questions", async ({ page, request }) => {
  const plans = await sql<{ name: string; price_cents: number; monthly_credits: number }>(
    "select name, price_cents, monthly_credits from public.plans where is_public and is_active and price_cents is not null order by sort_order",
  );
  const [bonus] = await sql<{ v: number }>("select (value #>> '{}')::int as v from public.platform_settings where key = 'signup_bonus_credits'");
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/");
  const cards = page.getByTestId("tarifs").getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
  await expect(cards).toHaveCount(plans.length);
  for (const p of plans) {
    const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: p.price_cents % 100 ? 2 : 0 }).format(p.price_cents / 100);
    await expect(page.getByTestId("tarifs").getByRole("listitem").filter({ hasText: p.name }).first()).toContainText(euros);
  }
  // Publications par mois = crédits mensuels / (série d'idées + rédaction), coûts lus dans la base.
  const [per] = await sql<{ n: number }>(
    "select sum(credits)::int as n from public.credit_operation_costs where is_active and operation_key in ('ideas.generate', 'post.generate')",
  );
  const counts = await page.getByTestId("publications-par-mois").allInnerTexts();
  expect(counts.map((t) => Number(t.replace(/\D/g, "")))).toEqual(plans.map((p) => Math.floor(p.monthly_credits / per!.n)));
  if ((bonus?.v ?? 0) > 0) await expect(page.getByTestId("bonus-inscription")).toContainText(`${bonus!.v} crédits offerts`);
  await expect(page.getByText("TVA non applicable")).toBeVisible();

  await expect(page.getByTestId("exemple-publication")).toContainText("carte d'hiver");
  // La maquette de téléphone lit la vraie vidéo en boucle, sans son, dès l'arrivée sur la page.
  const phoneVideo = page.getByTestId("exemple-publication").locator("video");
  await expect.poll(() => phoneVideo.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.3);
  const video = page.getByTestId("video-demo");
  await expect(video).toHaveAttribute("src", "/demo/brio-demo.mp4");
  expect((await request.get("/demo/brio-demo.mp4")).headers()["content-type"]).toContain("video/mp4");
  expect((await request.get("/demo/brio-demo.jpg")).status()).toBe(200);
  // La vidéo se lit (pas de blocage par la politique de sécurité).
  await video.evaluate(async (v: HTMLVideoElement) => { v.preload = "auto"; v.load(); await v.play(); });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.3);

  await page.getByText("Pourquoi pas ChatGPT ou Canva ?").click();
  await expect(page.getByText("sans écrire de consigne")).toBeVisible();
  await page.getByText("Qu'est-ce qu'un crédit ?").click();
  await expect(page.getByText("Génération de 5 idées de publications")).toBeVisible();
  expect(errors.filter((e) => /Content Security Policy|Refused/.test(e))).toEqual([]);
});
