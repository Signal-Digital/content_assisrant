# ENVIRONMENT — Variables, comptes et prérequis

> ⚠️ **Ne jamais coller une clé secrète dans le chat, dans un e-mail ou dans le code.**
> Les clés se saisissent uniquement dans les tableaux de bord sécurisés (Vercel, hébergeur du worker) ou via le formulaire sécurisé que je vous proposerai au moment voulu.

## 1. Environnements

| Environnement | Usage | Supabase | Stripe |
|---|---|---|---|
| Local / session de développement | Développement et tests | Supabase CLI (local) ou projet staging | Mode test |
| Staging (preview Vercel) | Vos validations de fin de phase | Projet `staging` | Mode test |
| Production | Clients réels | Projet `production` (plan Pro, région UE) | Mode live |

## 2. Variables d'environnement prévues

### Application web (Vercel)
| Variable | Secrète ? | Phase | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | non | 2 | URL publique du site |
| `NEXT_PUBLIC_SUPABASE_URL` | non | 2 | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | non (publique par conception, protégée par RLS) | 2 | Clé « Publishable » Supabase (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | **OUI** | 5 (requise) | Clé « Secret » Supabase (`sb_secret_…`), accès serveur complet — jamais côté navigateur |
| `LOG_LEVEL` | non | 2 | Niveau de journalisation (`info` par défaut) |
| `SENTRY_DSN` / `SENTRY_AUTH_TOKEN` | DSN non / token **oui** | 2 | Suivi des erreurs |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | non / **oui** | 3 | Anti-robot |
| `RESEND_API_KEY` | **OUI** | 3 | E-mails (aussi configuré comme SMTP dans Supabase Auth) |
| `ANTHROPIC_API_KEY` | **OUI** | 5 | Génération de texte |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | non / **oui** | plus tard | Non utilisé : la limitation de débit se fait en base (Phase 5) |
| `E2E_FAKE_AI` | non | 5 | **Tests locaux uniquement** : `1` = fournisseur IA factice. Refusé sur Vercel ; ne jamais le définir en ligne |
| `FAL_KEY` | **OUI** | 6 | Outils IA du Studio photo (fal.ai, paiement à l'usage, sans abonnement) |
| `OPENAI_API_KEY` (ou équivalent) | **OUI** | 7 | Transcription des vidéos (à décider en Phase 7) |
| `STRIPE_SECRET_KEY` | **OUI** | 8 | Paiements |
| `STRIPE_WEBHOOK_SECRET` | **OUI** | 8 | Vérification des webhooks |
| ~~`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`~~ | — | 8 | **Inutile** : le paiement se fait sur la page hébergée par Stripe (Checkout) |
| `CRON_SECRET` | **OUI** | 10 | Vidage nocturne de la corbeille (Vercel Cron, `/api/cron/purge`) : 24 caractères minimum, type Secret, Production |

### Worker média
`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `FAL_KEY` / `OPENAI_API_KEY`, `SENTRY_DSN`, `WORKER_CONCURRENCY`, `WORKER_ID`.

> Les **prix, crédits et coûts d'opérations ne sont pas des variables d'environnement** : ils sont en base et modifiables dans l'administration.

Le fichier `apps/web/.env.example` (sans aucune valeur secrète) sert de modèle ; les fichiers `.env*.local` sont exclus de Git.

### Projet Supabase de recette (staging)
- URL : `https://vmaezubwrctcxmeznfgb.supabase.co` — région `eu-west-1` (Irlande, UE).
- Migrations appliquées via `supabase/scripts/apply-remote.py` (jeton d'accès personnel `sbp_…`, stocké dans les secrets de l'environnement de développement, jamais dans le dépôt).
- Authentification (réglée par l'API de gestion) : mot de passe 8 caractères minimum avec lettres et chiffres ; URL du site `https://www.getbrio.fr` ; redirections autorisées : `https://www.getbrio.fr`, `https://getbrio.fr`, `https://contentassisrant-web.vercel.app` et `http://localhost:3000`.

### Préproduction en ligne (Vercel, offre Hobby gratuite)
- Projet `content_assisrant-web` (équipe Signal Digital), dossier racine `apps/web`, déployé automatiquement à chaque envoi sur la branche suivie.
- Adresse : **https://www.getbrio.fr** (domaine acheté chez OVH ; `getbrio.fr` redirige vers `www`, certificat HTTPS géré par Vercel). L'adresse technique https://contentassisrant-web.vercel.app reste active.
- DNS chez OVH : `@` A `216.198.79.1` ; `www` CNAME `33f1001954a10711.vercel-dns-017.com.` ; enregistrements MX / SPF d'OVH conservés pour les e-mails.
- Variables : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` (valeurs publiques, type « Config »). Toute modification d'une variable exige un redéploiement.
- Variables secrètes (type « Secret », environnements Production et Preview) : `ANTHROPIC_API_KEY` (clé dédiée à ce projet, créée dans la console Anthropic), `FAL_KEY` (fal.ai → Settings → API Keys ; compte en « Pay as you go », recharge automatique désactivée) et `SUPABASE_SECRET_KEY` (Supabase → Settings → API Keys → Secret key). Elles ne sont jamais copiées dans la conversation ni dans le dépôt.
- **E-mails d'authentification** : envoyés par le SMTP par défaut de Supabase (en anglais, limité à quelques envois par heure, adresses fictives refusées). Les modèles en français exigent un SMTP personnalisé : à brancher avec Resend dès que le nom de domaine est acheté.
- Tests de bout en bout : créent des comptes `@e2e.content-assistant.test` directement en base (via le jeton d'accès) puis les suppriment, logos compris.
- Réglages de création : Data API activée, accès automatique aux nouvelles tables **désactivé** (les accès sont accordés explicitement dans les migrations), RLS automatique **activé**.

## 3. Comptes à créer — démarches détaillées

Je vous guiderai pas à pas au début de chaque phase concernée. Vue d'ensemble :

1. **Supabase** (Phase 2) — supabase.com → créer une organisation → projet `staging`, **région Europe (Paris ou Francfort)**, mot de passe de base fort conservé dans un gestionnaire de mots de passe. La production sera créée en Phase 10 (plan Pro, 25 $/mois).
2. **Vercel** (Phase 2) — vercel.com → connexion avec GitHub → importer le dépôt. Gratuit pour les tests ; **plan Pro obligatoire avant toute commercialisation**.
3. **Sentry** (Phase 2) — sentry.io, offre gratuite, projet Next.js.
4. **Nom de domaine + Resend** (Phase 3) — acheter le domaine (OVH, Gandi…) ; sur resend.com ajouter le domaine et copier les enregistrements DNS (SPF, DKIM) chez le registrar. Je vous fournirai la liste exacte.
5. **Cloudflare Turnstile** (Phase 3) — gratuit, création d'un « widget » pour votre domaine.
    - Clé de site (publique) : `NEXT_PUBLIC_TURNSTILE_SITE_KEY` sur Vercel (Production), puis Redeploy. Clé secrète : uniquement dans Supabase → Authentication → Attack Protection → Captcha (Turnstile), jamais sur Vercel.
    - Ordre impératif : déployer la clé de site d'abord, activer le captcha dans Supabase ensuite (sinon plus personne ne peut se connecter).
    - Tests : la base « brio-tests » utilise la clé secrète de test Cloudflare `1x0000000000000000000000000000000AA` et `.env.local` la clé de site de test `1x00000000000000000000AA` (toujours validées).
6. **Anthropic** (Phase 5) — platform.claude.com → créer un compte organisation → ajouter un moyen de paiement et un crédit initial (ex. 20–50 $) → **définir une limite de dépense mensuelle** → créer une clé API dédiée « production » et une « staging ».
7. **Upstash** (Phase 5) — upstash.com, base Redis gratuite, région UE.
8. **fal.ai et/ou OpenAI** (Phase 6–7) — compte, crédit prépayé (10–20 $ suffisent pour les tests), limite de dépense, clé API.
9. **Fly.io ou Scaleway** (Phase 7) — compte + carte bancaire ; je déploierai le worker.
10. **Stripe** (Phase 8) — stripe.com → le **mode test** suffit pour développer ; l'activation du mode live demande SIRET, IBAN, pièce d'identité et informations de l'entreprise. Franchise en base de TVA : pas de Stripe Tax ; la mention « TVA non applicable, art. 293 B du CGI » est ajoutée automatiquement au pied de chaque facture par l'application.
    - Clés : `STRIPE_SECRET_KEY` (`sk_test_…`, type **Secret**, Production + Preview).
    - Webhook : point de terminaison `https://www.getbrio.fr/api/stripe/webhook`, événements `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed` → secret `whsec_…` dans `STRIPE_WEBHOOK_SECRET` (Secret).
    - Produits, prix et Portail client sont **créés par l'application** au premier paiement : rien à saisir à la main dans Stripe.
    - Tests : `pnpm --filter web exec playwright test e2e/8-abonnement.spec.ts` (webhooks signés localement) ; `E2E_BASE_URL=https://www.getbrio.fr … e2e/live-stripe.spec.ts` (vrai Stripe en mode test, horloges de test).

## 4. Prérequis à votre niveau (non technique)

**Aucune compétence en programmation n'est nécessaire.** Il vous faudra :
- Savoir naviguer dans les tableaux de bord des services ci-dessus (je fournis les étapes clic par clic).
- Un **gestionnaire de mots de passe** (Bitwarden, 1Password…) pour conserver les accès.
- Une **carte bancaire professionnelle** pour les services payants.
- Le temps de **tester chaque fin de phase** sur l'URL de préproduction (30 min à 1 h par phase) et me faire vos retours.

**Côté entreprise / juridique (avant la mise en vente)** :
- Structure juridique et SIRET (requis par Stripe live).
- CGU, CGV, politique de confidentialité, mentions légales, registre des traitements RGPD — idéalement relus par un juriste (je peux préparer des projets de base, qui ne remplacent pas un avis juridique).
- Échange avec votre **expert-comptable** : TVA, facturation électronique 2026–2027, traitement comptable des abonnements.

## 5. Outils de l'environnement de développement
- Node.js 22, pnpm, Supabase CLI, Stripe CLI, FFmpeg 6+, Docker (worker), Playwright (tests navigateur).

## Base de test (Phase 10)
- Les tests automatiques et le développement local utilisent le projet Supabase **`brio-tests`** (`jnerbgkqutlhcxgcdoqh`), jamais celui du site en ligne (`vmaezubwrctcxmeznfgb`). `apps/web/.env.local` pointe vers `brio-tests` ; les tests refusent de démarrer s'ils détectent la base du site en ligne.
- Seuls les tests en ligne (`E2E_BASE_URL=https://www.getbrio.fr`, fichiers `live-*.spec.ts`) visent le site en ligne : ils y créent des comptes temporaires puis les suppriment.
- Toute migration est appliquée d'abord à `brio-tests`, testée, puis au site en ligne : `python3 supabase/scripts/apply-remote.py <ref>`.

## Sauvegarde nocturne (GitHub Actions, `.github/workflows/backup.yml`)
Secrets du dépôt GitHub (Settings → Secrets and variables → Actions) :
- `SUPABASE_DB_URL` : adresse « Session pooler » du projet en ligne, avec le mot de passe de la base.
- `BACKUP_PASSPHRASE` : phrase de chiffrement des sauvegardes (à conserver aussi hors de GitHub).
Chaque nuit : copie de la base, restauration réelle dans une base vide avec comparaison du nombre de lignes, copie chiffrée gardée 30 jours. La connexion quotidienne empêche la mise en pause du projet gratuit. Les fichiers du stockage ne sont pas inclus.
