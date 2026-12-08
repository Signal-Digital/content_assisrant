# ARCHITECTURE — SaaS de création de contenu marketing par IA

> Nom commercial : **Brio** (slogan « Vos réseaux sociaux, avec brio. », domaine prévu getbrio.fr). Logo : `apps/web/src/components/layout/brand-logo.tsx` ; nom et slogan : `apps/web/src/config/brand.ts`.
> Statut : **Phase 1 — proposition à valider**. Aucun code applicatif n'a encore été écrit.
> Date de l'analyse : décembre 2026. Les prix cités sont indicatifs et doivent être revérifiés à l'ouverture des comptes.

---

## 1. Vue d'ensemble

```
                ┌──────────────────────────────────────────────────────────┐
 Navigateur ───▶│  Application Web Next.js (Vercel, région Paris cdg1)      │
 (desktop,      │  - Pages React / shadcn/ui (interface FR)                 │
 tablette,      │  - Server Actions & Route Handlers (API protégée)         │
 mobile)        │  - Génération de texte IA (synchrone, streaming)          │
                │  - Webhooks Stripe                                        │
                └───────┬───────────────┬───────────────┬──────────────────┘
                        │               │               │
        Upload direct   │               │ SQL + RLS     │ API serveur
        (URL signée,    ▼               ▼               ▼
        reprise TUS) ┌────────────┐ ┌──────────────┐ ┌──────────────────────┐
                     │ Supabase   │ │ Supabase      │ │ Fournisseurs externes │
                     │ Storage    │ │ Postgres      │ │ - Anthropic (texte)   │
                     │ (privé,    │ │ Auth, RLS     │ │ - Images IA (fal.ai / │
                     │ par org)   │ │ Realtime      │ │   OpenAI)             │
                     └─────▲──────┘ │ table `jobs`  │ │ - Transcription       │
                           │        └──────▲───────┘ │ - Stripe, Resend      │
                           │               │         └──────────▲───────────┘
                           │   récupère les jobs (SKIP LOCKED)  │
                           │               │                    │
                     ┌─────┴───────────────┴────────────────────┴───┐
                     │  Worker média (conteneur Docker + FFmpeg)     │
                     │  hébergé en UE (Fly.io Paris / Scaleway)      │
                     │  - Rendu vidéo 9:16, découpe, transitions     │
                     │  - Sous-titres (transcription + incrustation) │
                     │  - Traitements d'images lourds / IA image     │
                     │  - Progression écrite dans `jobs.progress`    │
                     └──────────────────────────────────────────────┘
```

### Principes directeurs

1. **Le serveur décide, le navigateur affiche.** Toute vérification (droits, crédits, quotas, validation) est faite côté serveur ou en base. Aucune clé API n'est exposée au navigateur.
2. **Isolation stricte des entreprises (multi-tenant)** : chaque ligne métier porte un `organization_id`, protégé par des politiques RLS Postgres. Même en cas de bug applicatif, la base refuse l'accès aux données d'une autre entreprise.
3. **Rien n'est codé en dur côté commercial** : offres, prix, crédits mensuels, coût de chaque opération IA, modèle IA utilisé — tout est en base et modifiable depuis l'administration.
4. **Opérations longues = tâches en arrière-plan** (table `jobs` + worker) avec suivi de progression en temps réel.
5. **Fournisseurs IA interchangeables** : une couche « adaptateur » isole chaque fournisseur. Changer de modèle ou de fournisseur ne demande pas de réécrire les écrans.
6. **Hébergement des données en Union européenne** (RGPD).

---

## 2. Choix techniques (validation de la stack proposée)

| Besoin | Choix retenu | Commentaire / alternative étudiée |
|---|---|---|
| Framework web | **Next.js 15+ (App Router), React, TypeScript strict** | Conforme. Server Components + Server Actions limitent l'exposition d'API. |
| UI | **Tailwind CSS + shadcn/ui + lucide-react** | Conforme. Thème bleu nuit / blanc / turquoise via variables CSS. |
| Base de données | **Supabase Postgres** | Conforme. RLS natif, fonctions SQL transactionnelles pour les crédits. |
| Authentification | **Supabase Auth** (e-mail + mot de passe, lien de réinitialisation) via `@supabase/ssr` | Conforme. Préféré à Clerk/Auth.js car directement intégré au RLS. MFA (TOTP) **obligatoire pour les administrateurs**. |
| Stockage fichiers | **Supabase Storage** (buckets privés, chemins préfixés par `organization_id`) | Conforme pour le MVP. Alternative future : Cloudflare R2 (sortie de données gratuite) si le volume vidéo explose. |
| Texte IA | **API Anthropic (Claude)** via SDK officiel `@anthropic-ai/sdk`, sorties structurées JSON | Un seul fournisseur texte suffit. Abstraction prévue pour basculer vers OpenAI si besoin. |
| Images IA | **fal.ai** (paiement à l'usage) via l'adaptateur `ImageProvider` du paquet `ai` : détourage `fal-ai/bria/background/remove`, agrandissement `fal-ai/recraft/upscale/crisp`, retouche par instruction `fal-ai/nano-banana-2/edit`, création `fal-ai/nano-banana-2` | **Retenu en Phase 6.** Le modèle de chaque opération est une donnée (`credit_operation_costs.model`) : on peut en changer sans modifier le code. |
| Retouches classiques | **sharp** (serveur) + **react-konva / react-easy-crop** (navigateur) | Recadrage, dimensions, luminosité/contraste, texte, logo : **sans IA, donc sans coût IA** et sans altérer l'authenticité. |
| Vidéo | **Phase 7 (retenu)** : montage et export **dans le navigateur** (WebCodecs via **Mediabunny**, encodeur AAC de secours en WebAssembly) — 0 € de frais fixes, compatible avec la limite de 50 Mo par fichier de Supabase Free. Prévu à terme : **FFmpeg** dans un **worker dédié** (conteneur Docker) | Indispensable : FFmpeg ne peut pas tourner de façon fiable sur les fonctions Vercel (durée, mémoire, taille du binaire). Remotion écarté (licence payante pour les entreprises, plus lourd). |
| Sous-titres | **API de transcription** (OpenAI `gpt-4o-transcribe`/Whisper ou Mistral Voxtral) → fichier ASS → incrustation FFmpeg | Self-hosting de Whisper possible plus tard pour réduire les coûts. |
| File de tâches | **Table Postgres `jobs`** + `SELECT … FOR UPDATE SKIP LOCKED` + Supabase Realtime pour la progression | Pas de service supplémentaire à payer. Alternatives (Inngest, Trigger.dev) envisageables si le volume grandit. |
| Paiement | **Stripe Checkout + Portail client + Webhooks**, Stripe Tax (TVA) en option | Conforme. Les offres sont créées en base puis synchronisées vers Stripe par l'admin. |
| E-mails | **Resend** (ou Brevo, société française) en SMTP personnalisé pour Supabase Auth | Le SMTP par défaut de Supabase est limité à quelques e-mails/heure : inutilisable en production. |
| Anti-abus | **Upstash Redis** (limitation de débit) + **Cloudflare Turnstile** (captcha inscription) | Offres gratuites suffisantes au démarrage. |
| Observabilité | **Sentry** (erreurs) + logs structurés **pino** + tables `audit_logs` / `ai_usage_logs` | |
| Hébergement | **Démarrage : un serveur UE (Hetzner/Scaleway) avec Docker** pour le site et le worker. **Croissance : Vercel Pro** (web) + worker dédié | Le plan Vercel gratuit (Hobby) interdit l'usage commercial : il ne sert qu'aux aperçus de développement. |
| Monorepo | **pnpm workspaces + Turborepo** | Partage des types et schémas de validation entre le site et le worker. |
| Validation | **Zod** (formulaires, API, réponses IA) | |
| Tests | **Vitest** (unitaires), **Playwright** (parcours), **pgTAP** (politiques RLS) | |

---

## 3. Organisation des dossiers

```
content_assisrant/
├── apps/
│   ├── web/                          # Application Next.js (déployée sur Vercel)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (public)/         # Accueil, tarifs, mentions légales, CGU/CGV, confidentialité
│   │   │   │   ├── (auth)/           # connexion, inscription, mot-de-passe-oublie, reinitialisation
│   │   │   │   ├── (app)/            # Espace client (layout avec navigation latérale)
│   │   │   │   │   ├── tableau-de-bord/
│   │   │   │   │   ├── idees/
│   │   │   │   │   ├── redaction/
│   │   │   │   │   ├── studio-photo/
│   │   │   │   │   ├── studio-video/
│   │   │   │   │   ├── bibliotheque/
│   │   │   │   │   ├── entreprise/   # Profil + identité visuelle
│   │   │   │   │   ├── abonnement/   # Offre, crédits, factures (portail Stripe)
│   │   │   │   │   └── parametres/   # Compte, sécurité, export/suppression RGPD
│   │   │   │   ├── admin/            # Espace administrateur (contrôle de rôle + MFA)
│   │   │   │   └── api/
│   │   │   │       ├── webhooks/stripe/
│   │   │   │       └── …             # Uniquement ce qui ne peut pas être une Server Action
│   │   │   ├── components/
│   │   │   │   ├── ui/               # Composants shadcn/ui
│   │   │   │   └── layout/           # Sidebar, en-tête, navigation mobile
│   │   │   ├── features/             # Un dossier par module métier
│   │   │   │   ├── brand/  ideas/  copywriting/  photo/  video/
│   │   │   │   ├── library/  credits/  billing/  admin/  gdpr/
│   │   │   │   └── (chaque module : actions.ts, queries.ts, schemas.ts, components/)
│   │   │   ├── lib/
│   │   │   │   ├── supabase/         # clients navigateur / serveur / admin (service role, serveur uniquement)
│   │   │   │   ├── stripe/  ratelimit/  logger/  errors/  auth/
│   │   │   └── middleware.ts         # Rafraîchissement de session, garde des routes
│   │   └── public/
│   └── worker/                       # Worker média (Docker + FFmpeg), déployé en UE
│       ├── src/
│       │   ├── queue/                # Récupération des jobs, verrouillage, relances
│       │   ├── jobs/                 # video-render, transcribe, image-ai, media-probe, cleanup
│       │   ├── ffmpeg/               # Construction des filtres (9:16, xfade, drawtext, ASS, logo)
│       │   └── index.ts
│       └── Dockerfile
├── packages/
│   ├── shared/                       # Schémas Zod, types, énumérations (jamais de prix !)
│   ├── db/                           # Types TypeScript générés depuis Supabase
│   └── ai/                           # Prompts versionnés + adaptateurs fournisseurs (texte, image, audio)
├── supabase/
│   ├── migrations/                   # Schéma SQL versionné (tables, RLS, fonctions)
│   ├── tests/                        # Tests pgTAP des politiques RLS et des crédits
│   ├── seed.sql                      # Données de démonstration (offres de test, coûts d'opérations)
│   └── config.toml
├── docs/                             # Documentation complémentaire (procédures, décisions)
├── .github/workflows/                # CI : lint, types, tests, sauvegarde nocturne
├── README.md  ARCHITECTURE.md  DATABASE.md  ROADMAP.md  ENVIRONMENT.md
└── package.json / pnpm-workspace.yaml / turbo.json
```

Les URL de l'espace client sont **en français** (`/tableau-de-bord`, `/studio-photo`…), cohérent avec l'interface.

---

## 4. Flux clés

### 4.1 Authentification et accès
1. Inscription (e-mail + mot de passe + Turnstile) → e-mail de confirmation → création automatique (trigger SQL) du `profile`, de l'`organization` et de l'adhésion `owner`.
2. Assistant d'accueil : remplissage du profil entreprise en 4 étapes simples.
3. Le `middleware` rafraîchit la session ; chaque Server Action revérifie l'utilisateur et son organisation.
4. Organisation `suspended` → accès en lecture seule / bloqué selon décision admin.
5. Espace `/admin` : rôle plateforme `admin` **et** session MFA (niveau `aal2`) exigés, vérifiés côté serveur à chaque requête.

### 4.2 Génération de texte (idées, publications) — synchrone
```
UI (clé d'idempotence fournie par le serveur, renouvelée après chaque réponse)
 ─▶ Server Action (features/generator/actions.ts)
      1. Valide l'entrée (Zod), entreprise active, profil suffisant
      2. Rejeu : si la clé est connue, renvoie le résultat déjà payé (double clic)
      3. Limites de débit en base (ai_recent_generations)
      4. ai_generations « pending » (unique par entreprise + clé)
      5. credits_reserve(org, opération, 'gen:<id>')        ← refuse si solde insuffisant
      6. Appel Claude (consignes + fiche entreprise en cache, sortie JSON validée, repli serveur)
      7a. Succès → enregistre idées / publication + credits_capture + jetons, coût, durée
      7b. Échec  → credits_release (remboursement intégral) + code d'erreur journalisé
```
Le modèle et ses réglages (effort, jetons max) sont lus dans `credit_operation_costs`. En tests locaux, un fournisseur factice déclaré remplace Claude (`E2E_FAKE_AI=1`, refusé sur Vercel).

### 4.2 bis Outils IA du Studio photo — synchrone (Phase 6)
```
UI ─▶ Server Action (identifiant de la photo + consigne seulement)
      ─▶ relit la photo dans le stockage privé avec les droits de l'utilisateur (RLS), réduit à 2 048 px
      ─▶ même orchestration que le texte : journal, limites, réservation, appel fal.ai (sync_mode : image
         renvoyée directement), traitement sharp (4 096 px max, miniature, PNG transparent pour le détourage)
      ─▶ nouvelle image `origin = 'ai'`, `ai_generated = true`, liée à sa génération et à sa photo d'origine
      ─▶ débit définitif — ou remboursement intégral en cas d'échec
```
Durée observée : de 1 à quelques dizaines de secondes ; la page autorise 120 s (`maxDuration`). Mention « Généré par IA » sur l'image et sur les visuels qui en dérivent (transparence, règlement européen sur l'IA).

### 4.2 ter Studio vidéo — dans le navigateur (Phase 7)
```
Navigateur : clips lus localement (jamais envoyés) ─▶ aperçu (<video> + canvas)
  Sous-titres : bande-son finale mixée et compressée (AAC 64 kb/s) ─▶ Server Action
      ─▶ orchestration (réservation de N crédits = minutes commencées) ─▶ fal.ai Scribe ─▶ mots horodatés
      ─▶ découpage en sous-titres ─▶ débit ou remboursement
  Export : chaque image dessinée sur un canvas (même fonction que l'aperçu) ─▶ H.264 + AAC (WebCodecs)
      ─▶ MP4 ≤ 50 Mo + miniature déposés dans le stockage « videos » ─▶ Server Action d'enregistrement
```

### 4.3 Opérations longues (rendu vidéo serveur — plus tard) — asynchrone
```
UI ─▶ Server Action : valide, réserve les crédits, insère un job `queued`
Worker : prend le job (SKIP LOCKED), met à jour progress 0→100 %, écrit le fichier dans Storage
         succès → capture des crédits ; échec définitif → libération des crédits
UI : écoute la ligne du job via Supabase Realtime (barre de progression), notification à la fin
Tâche planifiée : libère les réservations « orphelines » (worker planté) après un délai configurable
```

### 4.4 Imports de fichiers
- Le navigateur envoie **directement** vers Supabase Storage (URL signée / protocole TUS avec reprise), car Vercel limite le corps des requêtes à ~4,5 Mo.
- Contrôles : type MIME autorisé, extension, taille maximale par offre, quota de stockage par organisation.
- Après import, un job `media-probe` vérifie le **contenu réel** (sharp / ffprobe), extrait dimensions et durée, convertit les formats iPhone (HEIC, HEVC/MOV) et rejette les fichiers invalides.

### 4.5 Système de crédits (règles demandées)
Modèle **réservation → capture / libération** (détail SQL dans DATABASE.md) :

| Règle demandée | Mise en œuvre |
|---|---|
| Débiter uniquement après succès | Le débit n'est **définitif** (capture) qu'après succès ; avant, les crédits sont seulement « bloqués ». |
| Rembourser automatiquement en cas d'échec | `credits_release` appelé dans tous les chemins d'erreur + tâche de nettoyage des réservations expirées. |
| Éviter les doubles débits | Clé d'idempotence **unique** en base sur chaque opération ; un double clic renvoie la même réservation. |
| Historique complet | Grand livre `credit_transactions` en ajout seul (jamais modifié). |
| Empêcher les soldes négatifs | Contrainte `CHECK (balance >= 0)` + verrou de ligne pendant la réservation. |
| Contrôle côté serveur | Fonctions SQL `SECURITY DEFINER` appelables uniquement par le serveur ; aucune écriture possible depuis le navigateur. |

Pourquoi réserver avant ? Si l'on débitait seulement après coup, deux générations lancées en parallèle avec 1 seul crédit pourraient toutes deux réussir et rendre le solde négatif. La réservation empêche cela tout en respectant « pas de débit sans succès ».

### 4.6 Abonnements
- L'admin crée/modifie une offre en base ; le serveur crée le **Product/Price Stripe** correspondant (un prix Stripe n'étant pas modifiable, un changement de prix crée un nouveau Price et archive l'ancien ; les abonnés existants restent sur l'ancien prix sauf migration explicite).
- Le client souscrit via **Stripe Checkout** ; il gère carte, factures et résiliation via le **Portail client Stripe**.
- Webhooks traités de façon **idempotente** (table `stripe_events`) : `checkout.session.completed`, `customer.subscription.*`, `invoice.paid` (→ attribution des crédits du mois, une seule fois par facture), `invoice.payment_failed`.
- **Accès « accompagnement »** : abonnement de source `manual` attribué par l'admin, sans Stripe ; crédits mensuels attribués par une tâche planifiée (pg_cron).
- **Mise en œuvre (Phase 8)** : le webhook n'appelle pas l'API Stripe ; il lit l'événement signé (métadonnées `organization_id` posées par Brio, contrôlées par le client Stripe enregistré). Ordre des événements non garanti par Stripe → `subscriptions.stripe_event_at` : un événement plus ancien est ignoré. Les crédits du mois sont attribués sur `invoice.paid` (`subscription_create`, `subscription_cycle`) ; une hausse d'offre (`subscription_update` payée au prorata) crédite la différence. Le paiement se fait sur la page Stripe Checkout (aucune clé publique nécessaire).
- Politique de report des crédits non utilisés (cumul / remise à zéro / plafond) : **paramétrable par offre**.

---

## 5. Sécurité

| Thème | Mesure |
|---|---|
| Isolation des données | RLS sur toutes les tables + Storage ; fonction `is_org_member()` ; tests automatisés pgTAP prouvant qu'un utilisateur A ne voit rien de B. |
| Clés API | Uniquement en variables d'environnement serveur (Vercel / worker). La clé `service_role` Supabase n'est jamais importée dans un composant client (garde `server-only`). |
| Validation | Zod sur toutes les entrées ; validation des réponses IA avant enregistrement. |
| Permissions | Rôles plateforme (`user`, `support`, `admin`) + rôles organisation (`owner`, `admin`, `member`). |
| Fichiers | Liste blanche de types, taille max, vérification du contenu réel, ré-encodage, buckets privés, URL signées à durée courte. |
| Abus | Limites de débit par utilisateur/organisation, plafonds journaliers par offre, nombre de jobs simultanés limité, captcha à l'inscription, e-mail vérifié obligatoire avant usage IA. |
| Prompt injection | Les données saisies par le client sont passées comme données, jamais comme instructions ; sorties IA contraintes par schéma JSON. |
| Erreurs | Messages utilisateur en français et non techniques ; détails techniques uniquement dans Sentry/logs. |
| Journalisation | `audit_logs` (actions sensibles, actions admin), `ai_usage_logs` (chaque appel IA, coût estimé), logs applicatifs sans données personnelles inutiles. |
| En-têtes HTTP | CSP, HSTS, X-Frame-Options, Referrer-Policy. |
| Sauvegardes | Sauvegardes quotidiennes Supabase (Pro, 7 jours) + `pg_dump` chiffré nocturne vers un stockage externe UE + copie hebdomadaire des fichiers Storage (**non inclus** dans les sauvegardes Supabase). PITR en option ultérieure. |
| Admin | MFA obligatoire, toutes les actions tracées, accès service-role isolé dans des fonctions serveur dédiées. |

## 6. RGPD et conformité

- **Hébergement UE** : Supabase (région Paris `eu-west-3` ou Francfort), fonctions Vercel en `cdg1`, worker en France.
- **Sous-traitants hors UE** (Anthropic, OpenAI/fal.ai, Stripe, Vercel, Sentry…) : signer leurs DPA, vérifier les garanties de transfert (Data Privacy Framework / clauses contractuelles types), les lister dans la politique de confidentialité. Vérifier les options de non-conservation des données et de non-entraînement chez chaque fournisseur IA.
- **Droits des personnes** : export des données (archive ZIP) et suppression de compte depuis les paramètres ; table `data_requests` ; suppression effective après un délai de grâce (30 jours) incluant les fichiers ; conservation des seules données de facturation imposées par la loi (pièces comptables : 10 ans, conservées par Stripe).
- **Cookies** : uniquement cookies techniques + mesure d'audience sans cookie (ex. Plausible) → pas de bandeau intrusif nécessaire.
- **Droit à l'image** : clause CGU indiquant que le client garantit disposer des droits sur les photos/vidéos importées.
- **AI Act (UE)** : obligations de transparence sur les contenus générés/modifiés par IA applicables depuis août 2026 → marquage des visuels générés (métadonnées) et option de mention « contenu créé avec l'IA ». À valider avec un conseil juridique.
- **Facturation électronique (France)** : la réforme impose la réception des factures électroniques à toutes les entreprises depuis septembre 2026 et l'émission aux PME/TPE à partir de septembre 2027. Les factures Stripe pourraient ne pas suffire pour vos clients B2B à terme → **à valider avec votre expert-comptable**.

---

## 7. API et services externes nécessaires

| Service | Usage | Obligatoire pour | Compte à créer |
|---|---|---|---|
| GitHub | Code source, CI | Toutes phases | Déjà en place |
| Supabase | Base, Auth, Storage, Realtime | Phase 2 | 2 projets : `staging` et `production` |
| Vercel | Hébergement web | Phase 2 (preview), production | Plan Pro avant la mise en vente |
| Anthropic (Claude) | Idées, rédaction, hashtags, variantes | Phase 5 | Console Anthropic + moyen de paiement + plafond de dépenses |
| Fournisseur image IA (fal.ai et/ou OpenAI) | Retouche IA, détourage, génération | Phase 6 | Clé API + crédit prépayé |
| Transcription (OpenAI ou Mistral) | Sous-titres automatiques | Phase 7 | Clé API |
| Hébergeur worker (Fly.io ou Scaleway) | FFmpeg, tâches longues | Phase 7 | Compte + carte |
| Stripe | Abonnements, factures, TVA | Phase 8 | Compte activé (SIRET, IBAN, pièce d'identité) — mode test d'abord |
| Resend (ou Brevo) | E-mails transactionnels | Phase 3 | Compte + nom de domaine vérifié (SPF/DKIM) |
| Nom de domaine | Site + e-mails | Phase 3 | Registrar (OVH, Gandi…) |
| Sentry | Suivi des erreurs | Phase 2 | Offre gratuite |
| Upstash Redis | Limitation de débit | Phase 5 | Offre gratuite |
| Cloudflare Turnstile | Anti-robot inscription | Phase 3 | Gratuit |

---

## 8. Coûts prévisionnels

### 8.0 Plan retenu : démarrage économique (validé)

| Étape | Hébergement | Coût mensuel estimé |
|---|---|---|
| Développement (Phases 2–9) | Offres gratuites (Supabase Free, Vercel Hobby pour les aperçus, Sentry, Upstash, Resend) | **≈ 0 €** + 30–55 € ponctuels (crédits IA de test, domaine) |
| Bêta / premiers clients | Un serveur loué en UE (Hetzner ou Scaleway, Docker) hébergeant le site **et** le worker vidéo ; Supabase Free | **≈ 10–15 €** |
| Premier client payant | Passage à **Supabase Pro** (sauvegardes, stockage vidéo) | **≈ 35 €** |
| Croissance | Vercel Pro + worker dédié (tableau ci-dessous) | **≈ 60–90 $** puis plus |

Le code reste identique dans tous les cas (application conteneurisée) : seul l'hébergement change. Les coûts IA sont variables, payés d'avance par les abonnements et plafonnés par les crédits et des limites de dépense chez chaque fournisseur. Exception : les clients « accompagnement », dont la consommation est à votre charge (plafond de crédits à fixer).

### 8.1 Coûts fixes mensuels (infrastructure, configuration « confort »)

| Poste | Démarrage (0–50 clients) | Croissance (~200–500 clients) |
|---|---|---|
| Vercel Pro | 20 $ / membre | 20–60 $ (+ dépassements éventuels) |
| Supabase Pro (8 Go base, 100 Go fichiers inclus) | 25 $ | 25 $ + ~0,02 $/Go stocké + trafic sortant ~0,09 $/Go au-delà des quotas + éventuelle montée de puissance (≈ 50–110 $) |
| Supabase projet de recette (staging) | 0 $ (gratuit, mis en pause si inactif) | 10–25 $ |
| Worker FFmpeg (2 vCPU / 4 Go) | 10–30 $ | 50–150 $ (plusieurs instances) |
| Resend | 0 $ (3 000 e-mails/mois) | 20 $ |
| Sentry | 0 $ | 26 $ |
| Upstash, Turnstile | 0 $ | 0–10 $ |
| Sauvegarde externe (stockage objet UE) | 1–5 $ | 5–20 $ |
| Nom de domaine | ~1–2 €/mois (15–20 €/an) | idem |
| **Total fixe estimé** | **≈ 60–90 $ / mois** | **≈ 200–450 $ / mois** |

### 8.2 Coûts variables IA (par opération, ordre de grandeur)

**Texte — tarifs Anthropic actuels (par million de jetons, entrée / sortie)** :

| Modèle | Entrée | Sortie | Coût estimé « 10 idées » (~3 k jetons entrée, ~3–4 k sortie avec raisonnement) | Coût estimé « 1 publication + 3 variantes » |
|---|---|---|---|---|
| Claude Opus 5.5 (`claude-opus-5-5`) — qualité maximale | 4 $ | 20 $ | ≈ 0,07–0,10 $ | ≈ 0,04–0,06 $ |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`) | 2 $ | 10 $ | ≈ 0,04–0,05 $ | ≈ 0,02–0,03 $ |
| Claude Haiku 5.5 (`claude-haiku-5-5`) — économique | 0,10 $ | 0,50 $ | ≈ 0,002–0,005 $ | ≈ 0,001–0,003 $ |

Proposition : démarrer avec **Claude Opus 5.5** (meilleure qualité rédactionnelle en français), le modèle étant **paramétrable par opération depuis l'admin**. Passer certaines opérations simples (hashtags, reformulations) sur Sonnet ou Haiku est une décision commerciale qui vous appartient ; nous comparerons la qualité sur des exemples réels en Phase 5 avant de trancher. La **mise en cache des prompts** (profil entreprise réutilisé) réduira encore le coût des entrées.

**Images IA** (fourchettes de marché, à confirmer) : retouche/génération 0,02–0,10 $ par image ; détourage ~0,01 $ ; agrandissement 0,01–0,05 $.
**Transcription** : ~0,003–0,006 $ par minute d'audio.
**Rendu vidéo** : pas de coût par appel (temps de calcul du worker, compris dans le coût fixe) ; principal coût = stockage et téléchargement des fichiers.

### 8.3 Exemple de coût par client « Pro » actif / mois
60 générations de texte + 20 retouches IA + 5 vidéos de 2 min sous-titrées + 2 Go de fichiers :
- avec Opus 5.5 : ≈ 5–8 $ ; avec Sonnet 5.5 : ≈ 3–5 $.
Ces chiffres serviront à fixer le **coût en crédits de chaque opération** pour garantir votre marge (objectif : coût IA < 20–25 % du prix de l'abonnement).

### 8.4 Frais de paiement
Stripe (cartes européennes standard) : ~1,5 % + 0,25 € par paiement ; Stripe Billing ~0,7 % du montant facturé ; Stripe Tax ~0,5 % si activé. Barème exact à vérifier dans votre tableau de bord Stripe.

---

## 9. Risques techniques identifiés

| # | Risque | Impact | Mesure proposée |
|---|---|---|---|
| 1 | FFmpeg impossible sur Vercel (durée, mémoire) | Bloquant pour la vidéo | Worker Docker séparé dès la Phase 7. |
| 2 | Limite d'upload Vercel (~4,5 Mo) et gros fichiers vidéo depuis mobile en 4G | Échecs d'import | Upload direct vers Storage avec reprise (TUS). |
| 3 | Formats iPhone (HEIC, HEVC, MOV), vidéos verticales tournées | Fichiers illisibles | Conversion automatique au job `media-probe`. |
| 4 | IA image qui altère le produit ou les visages | Perte de confiance, risque juridique | Retouches non génératives par défaut, IA sur demande explicite, original toujours conservé, comparaison avant/après. |
| 5 | Dérive des coûts IA (abus, boucles, prix fournisseurs) | Perte de marge | Crédits, plafonds journaliers, plafond de dépense chez chaque fournisseur, suivi du coût réel par opération dans l'admin, alertes. |
| 6 | Dépendance/évolution des fournisseurs IA (prix, modèles retirés) | Régression | Adaptateurs + modèle paramétrable en base + prompts versionnés. |
| 7 | Erreur dans une politique RLS | Fuite de données | Tests pgTAP obligatoires en CI, revue de sécurité en Phase 10. |
| 8 | Incohérence Stripe ↔ base (webhook perdu ou doublé) | Crédits erronés | Webhooks idempotents, rapprochement quotidien automatique. |
| 9 | Croissance du stockage vidéo et du trafic sortant | Coûts | Quotas par offre, suppression automatique des rendus intermédiaires après N jours, compression. |
| 10 | Délivrabilité des e-mails (spam) | Clients bloqués à l'inscription | SMTP personnalisé, SPF/DKIM/DMARC sur votre domaine. |
| 11 | Complexité d'un éditeur vidéo sur mobile | UX dégradée | Éditeur volontairement simple (liste de séquences, gabarits), aperçu, rendu final côté serveur. |
| 12 | Conformité (AI Act, droit à l'image, facturation électronique, transferts hors UE) | Juridique | Points listés au §6, validation par un juriste et un expert-comptable avant commercialisation. |
| 13 | Projet Supabase gratuit mis en pause après inactivité | Indisponibilité | Plan Pro pour la production. |
| 14 | Polices de sous-titres / titres (licences) | Juridique | Uniquement des polices libres (OFL), embarquées dans le worker. |

---

## 10. Évolutivité (hors MVP prévu dans l'architecture)

| Fonction future | Préparation dès le MVP |
|---|---|
| Publication automatique / OAuth réseaux sociaux | Table `social_accounts` (jetons chiffrés) prévue dans le schéma ; `posts.status` inclut `scheduled`/`published`. |
| Calendrier éditorial | Champ `posts.scheduled_for` présent dès le départ. |
| Statistiques de publications | Table `post_metrics` prévue (non créée au MVP). |
| Collaboration | Modèle `organization_members` avec rôles déjà en place. |
| Éditeur vidéo avancé | Projet vidéo stocké en JSON de « timeline » versionné, extensible. |
| Packs de crédits ponctuels | Grand livre de crédits générique (`type = purchase`). |
| Nouveaux fournisseurs IA | Interface d'adaptateur dans `packages/ai`. |
