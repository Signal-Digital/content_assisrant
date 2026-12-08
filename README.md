# Brio — Vos réseaux sociaux, avec brio.

Nom commercial : **Brio** (domaine prévu : getbrio.fr). Ancien nom de code : « Content Assistant ».
Plateforme SaaS permettant aux commerçants, artisans et petites entreprises de créer leur contenu marketing pour **Instagram, TikTok et LinkedIn** grâce à l'intelligence artificielle : idées de publications, rédaction, visuels et montages vidéo simples à partir de leurs propres médias.

## État du projet

| Phase | Statut |
|---|---|
| 1 — Analyse et architecture | ✅ Proposition rédigée — **en attente de votre validation** |
| 2 — Socle technique | ✅ Réalisée |
| 3 — Authentification et entreprises | ✅ Réalisée |
| 4 — Tableau de bord | ✅ Réalisée — en attente de votre validation |
| 5 à 10 | ⏳ Non commencées |

Intégration réellement testée : **Supabase** (base, authentification, stockage) sur le projet de recette.
Pas encore branchés : envoi d'e-mails personnalisés (Resend), captcha (Turnstile), IA, Stripe.

## Documentation

| Document | Contenu |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Architecture technique, organisation des dossiers, flux, sécurité, RGPD, services externes, **coûts**, **risques** |
| [DATABASE.md](./DATABASE.md) | Schéma de base de données, politiques RLS, système de crédits, stockage |
| [ROADMAP.md](./ROADMAP.md) | Planning des 10 phases, durées estimées, accès nécessaires par phase |
| [ENVIRONMENT.md](./ENVIRONMENT.md) | Variables d'environnement, comptes à créer, **prérequis** de votre côté |

## Stack retenue (résumé)

Next.js · React · TypeScript · Tailwind CSS · shadcn/ui · Supabase (Postgres, Auth, Storage, RLS, Realtime) · API Claude (Anthropic) · fal.ai / OpenAI (images, transcription) · FFmpeg dans un worker Docker dédié · Stripe · Vercel · Resend · Sentry · Upstash.

Seul écart notable par rapport à la stack envisagée : **le traitement vidéo FFmpeg tourne dans un petit serveur séparé (worker)** et non sur Vercel, qui ne permet pas ce type de traitement long.

## Décisions attendues de votre part avant la Phase 2

1. **Validation de l'architecture** (ou demandes de modification).
2. ~~Hébergement~~ ✅ **Plan économique retenu** : offres gratuites pendant le développement, puis un serveur UE à ~10 €/mois pour le site et le worker vidéo (voir ARCHITECTURE.md §8.0).
3. **Modèle IA de rédaction** : Claude Opus 5.5 (qualité maximale) proposé par défaut ; Sonnet 5.5 ou Haiku 5.5 possibles pour réduire les coûts — modifiable à tout moment dans l'admin.
4. **Nom du projet** (peut attendre la Phase 10 ; seul le nom de domaine est nécessaire en Phase 3).
5. Plus tard (Phase 8) : prix des offres, crédits mensuels, politique de report des crédits, essai gratuit oui/non.

## Structure

```
apps/web          Application Next.js (interface + serveur)
apps/worker       Worker média FFmpeg (Phase 7)
packages/shared   Types et libellés partagés
supabase/         Migrations SQL, tests des règles de sécurité
```

## Démarrage (développeur)

Prérequis : Node.js 22, pnpm 10, Postgres 16 (pour les tests de base de données).

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # puis compléter
pnpm dev                                       # http://localhost:3000
```

| Commande | Rôle |
|---|---|
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Contrôles de qualité |
| `pnpm build` | Compilation de production |
| `pnpm db:test` | Applique les migrations sur un Postgres vierge et vérifie l'isolation entre entreprises |
| `pnpm --filter web test:e2e` | Parcours navigateur (Playwright, ordinateur + mobile) contre Supabase de recette — après `pnpm build` ; nécessite le jeton d'accès Supabase (voir ENVIRONMENT.md) |

Point de contrôle technique : `GET /api/health` indique si l'application joint Supabase.

> Environnement de développement cloud uniquement : le serveur Node doit être lancé avec `NODE_USE_ENV_PROXY=1` pour passer par le proxy réseau. Inutile en production.
