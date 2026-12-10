/**
 * Accès « administrateur » à la base de TEST via l'API de gestion Supabase,
 * uniquement pour créer/supprimer les comptes de test.
 *
 * Les tests locaux tournent sur le projet « brio-tests », jamais sur la base du site
 * en ligne. Seuls les tests en ligne (E2E_BASE_URL, fichiers live-*.spec.ts) visent
 * le site en ligne : ils y créent des comptes temporaires puis les suppriment.
 */
export const TEST_PROJECT_REF = "jnerbgkqutlhcxgcdoqh";
export const LIVE_PROJECT_REF = "vmaezubwrctcxmeznfgb";
const live = Boolean(process.env.E2E_BASE_URL);
const PROJECT_REF =
  process.env.E2E_SUPABASE_PROJECT_REF ?? (live ? LIVE_PROJECT_REF : TEST_PROJECT_REF);
if (!live && PROJECT_REF === LIVE_PROJECT_REF) {
  throw new Error(
    "Sécurité : les tests locaux ne doivent jamais utiliser la base du site en ligne.",
  );
}
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN ?? "proxy-injected";

export const E2E_DOMAIN = "e2e.content-assistant.test";
export const E2E_PASSWORD = "Testeur2026";

export async function sql<T = Record<string, unknown>>(
  query: string,
): Promise<T[]> {
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({ query }),
    },
  );
  if (!res.ok) throw new Error(`SQL ${res.status}: ${await res.text()}`);
  return (await res.json()) as T[];
}

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Crée un utilisateur confirmé (déclenche la création automatique de l'entreprise). */
export async function createTestUser(
  key: string,
  meta: { full_name: string; company_name: string },
  opts: { keepSignupBonus?: boolean } = {},
) {
  const email = `${key}@${E2E_DOMAIN}`;
  await sql(`
    with u as (
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
        ${lit(email)}, extensions.crypt(${lit(E2E_PASSWORD)}, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', ${lit(JSON.stringify(meta))}::jsonb, now(), now(), '', '', '', '')
      returning id, email
    )
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    select gen_random_uuid(), u.id, u.id::text,
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
    from u;`);
  // Les parcours existants partent d'un solde nul : on retire le bonus d'inscription
  // (tracé comme une expiration), sauf pour les tests de l'abonnement.
  if (!opts.keepSignupBonus) {
    await sql(`
      with o as (select o.id from public.organizations o join auth.users u on u.id = o.created_by
                 where u.email = ${lit(email)}),
      w as (update public.credit_wallets set balance = 0 where organization_id = (select id from o) and balance > 0
            returning organization_id, balance + 0 as old)
      insert into public.credit_transactions (organization_id, type, amount, credits, balance_after, idempotency_key, reason)
      select w.organization_id, 'expiry', -t.amount, t.amount, 0, 'e2e-sans-bonus', 'Test : bonus retiré'
      from w join public.credit_transactions t on t.organization_id = w.organization_id and t.idempotency_key = 'signup_bonus';
      update public.organizations set access_mode = 'none'
      where id = (select o.id from public.organizations o join auth.users u on u.id = o.created_by where u.email = ${lit(email)});`);
  }
  return { email, password: E2E_PASSWORD };
}

/** Supprime tous les comptes de test et leurs entreprises. */
export async function deleteTestUsers() {
  // Logos des entreprises de test (la suppression SQL directe est bloquée par défaut).
  await sql(`
    set local storage.allow_delete_query = 'true';
    delete from storage.objects where bucket_id in ('brand', 'photos', 'videos') and (storage.foldername(name))[1] in (
      select o.id::text from public.organizations o join auth.users u on u.id = o.created_by
      where u.email like '%@${E2E_DOMAIN}');
    delete from public.stripe_events where id like 'evt_e2e_%';
    delete from public.audit_logs where actor_id in (select id from auth.users where email like '%@${E2E_DOMAIN}');
    delete from public.organizations where created_by in (select id from auth.users where email like '%@${E2E_DOMAIN}');
    delete from auth.users where email like '%@${E2E_DOMAIN}';`);
  // Données de référence créées pour les tests (offre et coût d'opération fictifs).
  await sql(`
    delete from public.plans where code like 'e2e-%';
    delete from public.credit_operation_costs where operation_key like 'e2e.%';`);
}

export async function orgOf(email: string) {
  const rows = await sql<{ id: string; logo_path: string | null; no_face_camera: boolean }>(`
    select o.id, b.logo_path, b.no_face_camera from public.organizations o
    join auth.users u on u.id = o.created_by
    join public.brand_profiles b on b.organization_id = o.id
    where u.email = ${lit(email)}`);
  return rows[0]!;
}

/** Remplit le compte « claire » : crédits, abonnement, consommation, idées et publications. */
export async function seedDashboardData(email: string) {
  await sql(`
    do $$
    declare
      org uuid := (select o.id from public.organizations o join auth.users u on u.id = o.created_by
                   where u.email = ${lit(email)});
      r uuid;
    begin
      insert into public.credit_operation_costs (operation_key, label, credits)
        values ('e2e.operation', 'Opération de test', 3) on conflict do nothing;
      insert into public.plans (code, name, monthly_credits) values ('e2e-pro', 'Offre E2E', 50)
        on conflict (code) do nothing;
      insert into public.subscriptions (organization_id, plan_id, source, status, current_period_end)
        select org, id, 'manual', 'active', '2027-01-15T12:00:00Z' from public.plans where code = 'e2e-pro';

      perform public.credits_grant(org, 50, 'grant_subscription', 'e2e-facture');
      r := public.credits_reserve(org, 'e2e.operation', 'e2e-op-1');
      perform public.credits_capture(r);
      r := public.credits_reserve(org, 'e2e.operation', 'e2e-op-2');
      perform public.credits_capture(r);
      r := public.credits_reserve(org, 'e2e.operation', 'e2e-op-3'); -- en cours

      insert into public.content_ideas (organization_id, title, platform, format, hook, is_favorite, created_at) values
        (org, 'Les coulisses de l''atelier', 'instagram', 'reel', 'Vous ne devinerez jamais…', false, now() - interval '2 hours'),
        (org, 'Trois conseils d''entretien', 'linkedin', 'carousel', null, true, now() - interval '1 day');
      insert into public.posts (organization_id, platform, title, status) values
        (org, 'instagram', 'Nouvelle collection d''hiver', 'final'),
        (org, 'tiktok', 'Avant / après', 'draft');
      update public.brand_profiles set onboarding_completed_at = now() where organization_id = org;
    end $$;`);
}

/** Marque l'assistant d'accueil comme terminé (pour tester le tableau de bord directement). */
export async function completeOnboarding(email: string) {
  await sql(`
    update public.brand_profiles set onboarding_completed_at = now()
    where organization_id = (select o.id from public.organizations o join auth.users u on u.id = o.created_by
                             where u.email = ${lit(email)});`);
}

/** Compte prêt à générer : profil d'entreprise rempli et crédits offerts. */
export async function seedGeneratorAccount(email: string, credits: number) {
  await sql(`
    do $$
    declare
      org uuid := (select o.id from public.organizations o join auth.users u on u.id = o.created_by
                   where u.email = ${lit(email)});
    begin
      update public.brand_profiles set
        business_name = 'Pâtisserie Gaston', sector = 'Pâtisserie', location = 'Lyon',
        description = 'Pâtisserie artisanale de quartier.', social_networks = '{instagram,linkedin}',
        onboarding_completed_at = now()
      where organization_id = org;
      perform public.credits_grant(org, ${credits}, 'grant_manual', 'e2e-generateur', null, 'Crédits de test');
    end $$;`);
}

/** État des crédits et des générations d'une entreprise de test. */
export async function generatorState(email: string) {
  const rows = await sql<{
    balance: number;
    reserved: number;
    generations: number;
    failed: number;
    captures: number;
    releases: number;
  }>(`
    select w.balance, w.reserved,
      (select count(*)::int from public.ai_generations g where g.organization_id = o.id) as generations,
      (select count(*)::int from public.ai_generations g where g.organization_id = o.id and g.status = 'failed') as failed,
      (select count(*)::int from public.credit_transactions t where t.organization_id = o.id and t.type = 'capture') as captures,
      (select count(*)::int from public.credit_transactions t where t.organization_id = o.id and t.type = 'release') as releases
    from public.organizations o join auth.users u on u.id = o.created_by
    join public.credit_wallets w on w.organization_id = o.id
    where u.email = ${lit(email)}`);
  return rows[0]!;
}

export async function latestPostId(email: string) {
  const rows = await sql<{ id: string }>(`
    select p.id from public.posts p join public.organizations o on o.id = p.organization_id
    join auth.users u on u.id = o.created_by where u.email = ${lit(email)} order by p.created_at desc limit 1`);
  return rows[0]?.id;
}

/** Compte du Studio photo : profil terminé, couleurs de marque définies. */
export async function seedStudioAccount(email: string) {
  await sql(`
    update public.brand_profiles set business_name = 'Fleurs Pauline', sector = 'Fleuriste',
      colors = '{"primary":"#7a1f3d","secondary":"#f7efe6","accent":"#e0a030"}', onboarding_completed_at = now()
    where organization_id = (select o.id from public.organizations o join auth.users u on u.id = o.created_by
                             where u.email = ${lit(email)});`);
}

export type MediaRow = {
  id: string;
  origin: string;
  storage_path: string;
  mime_type: string;
  width: number;
  height: number;
  parent_asset_id: string | null;
  deleted_at: string | null;
  original_filename: string | null;
  organization_id: string;
};

export async function mediaOf(email: string) {
  return sql<MediaRow>(`
    select m.id, m.origin, m.storage_path, m.mime_type, m.width, m.height, m.parent_asset_id, m.deleted_at,
      m.original_filename, m.organization_id
    from public.media_assets m join public.organizations o on o.id = m.organization_id
    join auth.users u on u.id = o.created_by where u.email = ${lit(email)} order by m.created_at`);
}

export async function projectsOf(email: string) {
  return sql<{
    id: string;
    aspect_ratio: string;
    output_asset_id: string;
    title: string;
    template_key: string | null;
  }>(`
    select p.id, p.aspect_ratio, p.output_asset_id, p.title, p.template_key
    from public.photo_projects p join public.organizations o on o.id = p.organization_id
    join auth.users u on u.id = o.created_by where u.email = ${lit(email)} and p.deleted_at is null`);
}

/** Ajoute des crédits de test à une entreprise. */
export async function grantCredits(
  email: string,
  credits: number,
  key: string,
) {
  await sql(`
    select public.credits_grant(
      (select o.id from public.organizations o join auth.users u on u.id = o.created_by where u.email = ${lit(email)}),
      ${credits}, 'grant_manual', ${lit(key)}, null, 'Crédits de test');`);
}

/** Images produites par l'IA et génération correspondante. */
export async function aiImagesOf(email: string) {
  return sql<{
    id: string;
    mime_type: string;
    width: number;
    height: number;
    parent_asset_id: string | null;
    ai_generated: boolean;
    operation: string;
    status: string;
    provider: string;
    cost_usd_estimated: number | null;
    credits_charged: number | null;
  }>(`
    select m.id, m.mime_type, m.width, m.height, m.parent_asset_id, m.ai_generated,
      g.operation_key as operation, g.status, g.provider, g.cost_usd_estimated::float8 as cost_usd_estimated, g.credits_charged
    from public.media_assets m join public.ai_generations g on g.id = m.generation_id
    join public.organizations o on o.id = m.organization_id
    join auth.users u on u.id = o.created_by where u.email = ${lit(email)} and m.origin = 'ai' order by m.created_at`);
}

/** Projets vidéo et vidéos finales d'une entreprise de test. */
export async function videoProjectsOf(email: string) {
  return sql<{
    id: string;
    title: string;
    aspect_ratio: string;
    edit_state: {
      clips: { trimStart: number; trimEnd: number }[];
      subtitles: { cues: { text: string }[]; enabled: boolean };
    };
    output_asset_id: string | null;
    organization_id: string;
  }>(`
    select p.id, p.title, p.aspect_ratio, p.edit_state, p.output_asset_id, p.organization_id
    from public.video_projects p join public.organizations o on o.id = p.organization_id
    join auth.users u on u.id = o.created_by where u.email = ${lit(email)} and p.deleted_at is null order by p.created_at`);
}

export async function videoAssetsOf(email: string) {
  return sql<{
    id: string;
    storage_path: string;
    size_bytes: number;
    width: number;
    height: number;
    duration_seconds: number;
    deleted_at: string | null;
    metadata: { thumb_path?: string };
  }>(`
    select m.id, m.storage_path, m.size_bytes, m.width, m.height, m.duration_seconds::float8 as duration_seconds, m.deleted_at, m.metadata
    from public.media_assets m join public.organizations o on o.id = m.organization_id
    join auth.users u on u.id = o.created_by where u.email = ${lit(email)} and m.kind = 'video' order by m.created_at`);
}

/** Offre de test liée à un faux produit Stripe (supprimée au nettoyage : code « e2e-… »). */
export async function seedStripeTestPlans() {
  await sql(`
    insert into public.plans (code, name, price_cents, monthly_credits, credit_rollover, rollover_cap,
      stripe_product_id, stripe_price_id, is_public, is_active, sort_order)
    values
      ('e2e-stripe-essentiel', 'E2E Essentiel', 1900, 150, 'capped', 300, 'prod_e2e_essentiel', 'price_e2e_essentiel', false, true, 900),
      ('e2e-stripe-pro', 'E2E Pro', 3900, 400, 'capped', 800, 'prod_e2e_pro', 'price_e2e_pro', false, true, 901)
    on conflict (code) do nothing;`);
}

/** Rattache un client Stripe fictif à l'entreprise du compte. */
export async function setStripeCustomer(email: string, customerId: string) {
  const rows = await sql<{ id: string }>(`
    update public.organizations set stripe_customer_id = ${lit(customerId)}
    where id = (select o.id from public.organizations o join auth.users u on u.id = o.created_by where u.email = ${lit(email)})
    returning id`);
  return rows[0]!.id;
}

export async function billingState(email: string) {
  const rows = await sql<{
    balance: number;
    access_mode: string;
    plan: string | null;
    status: string | null;
    events: number;
  }>(`
    select w.balance, o.access_mode::text,
      (select p.code from public.subscriptions s join public.plans p on p.id = s.plan_id
       where s.organization_id = o.id order by s.updated_at desc limit 1) as plan,
      (select s.status::text from public.subscriptions s where s.organization_id = o.id order by s.updated_at desc limit 1) as status,
      (select count(*)::int from public.stripe_events e where e.organization_id = o.id) as events
    from public.organizations o join auth.users u on u.id = o.created_by
    join public.credit_wallets w on w.organization_id = o.id where u.email = ${lit(email)}`);
  return rows[0]!;
}

/** Donne un rôle plateforme (admin / support) à un compte de test. */
export async function setPlatformRole(
  email: string,
  role: "admin" | "support" | "user",
) {
  await sql(`update public.profiles set platform_role = '${role}'
    where id = (select id from auth.users where email = ${lit(email)})`);
}

export async function orgState(email: string) {
  const rows = await sql<{
    id: string;
    status: string;
    access_mode: string;
    balance: number;
  }>(`
    select o.id, o.status::text, o.access_mode::text, w.balance
    from public.organizations o join auth.users u on u.id = o.created_by
    join public.credit_wallets w on w.organization_id = o.id where u.email = ${lit(email)}`);
  return rows[0]!;
}

export async function auditOf(orgId: string) {
  return sql<{ action: string; actor_role: string }>(`
    select action, actor_role from public.audit_logs where organization_id = '${orgId}' order by id`);
}
