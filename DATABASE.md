# DATABASE — Schéma de données (proposition Phase 1)

> Base : **PostgreSQL (Supabase)**. Toutes les tables sont dans le schéma `public` sauf mention contraire.
> Conventions : clés `uuid` (`gen_random_uuid()`), dates `timestamptz`, montants en **centimes** (`integer`), `created_at` / `updated_at` partout, suppression logique (`deleted_at`) sur les données métier.
> Ce document décrit le schéma cible ; les migrations SQL seront écrites en Phase 2+ dans `supabase/migrations/`.

---

## 1. Diagramme des relations

```mermaid
erDiagram
    auth_users ||--|| profiles : "1-1"
    profiles ||--o{ organization_members : ""
    organizations ||--o{ organization_members : ""
    organizations ||--|| brand_profiles : ""
    organizations ||--o| subscriptions : "abonnement courant"
    plans ||--o{ subscriptions : ""
    organizations ||--|| credit_wallets : ""
    organizations ||--o{ credit_transactions : ""
    credit_operation_costs ||--o{ credit_transactions : ""
    organizations ||--o{ jobs : ""
    organizations ||--o{ ai_usage_logs : ""
    organizations ||--o{ content_ideas : ""
    organizations ||--o{ posts : ""
    content_ideas ||--o{ posts : "idée source"
    posts ||--o{ post_variants : ""
    posts ||--o{ post_media : ""
    media_assets ||--o{ post_media : ""
    organizations ||--o{ media_assets : ""
    media_assets ||--o{ media_assets : "dérivé de"
    organizations ||--o{ photo_projects : ""
    organizations ||--o{ video_projects : ""
    media_assets ||--o| transcripts : ""
    organizations ||--o{ data_requests : ""
```

---

## 2. Énumérations

| Type | Valeurs |
|---|---|
| `platform_role` | `user`, `support`, `admin` |
| `org_role` | `owner`, `admin`, `member` |
| `org_status` | `active`, `suspended`, `pending_deletion`, `deleted` |
| `access_mode` | `none`, `trial`, `subscription`, `included` (accompagnement) |
| `social_platform` | `instagram`, `tiktok`, `linkedin` (extensible) |
| `content_format` | `post_image`, `carousel`, `reel`, `story`, `video_short`, `text_post`, `article` |
| `subscription_status` | `trialing`, `active`, `past_due`, `canceled`, `unpaid`, `incomplete`, `paused` |
| `subscription_source` | `stripe`, `manual` |
| `credit_tx_type` | `grant_subscription`, `grant_manual`, `purchase`, `reserve`, `capture`, `release`, `refund`, `adjustment`, `expiry` |
| `job_status` | `queued`, `running`, `succeeded`, `failed`, `cancelled` |
| `job_type` | `media_probe`, `image_ai_edit`, `image_generate`, `background_remove`, `video_transcribe`, `video_render`, `export_data`, `cleanup` |
| `media_kind` | `image`, `video`, `audio`, `logo`, `subtitle` |
| `media_origin` | `upload`, `ai_generated`, `edited`, `rendered` |
| `post_status` | `draft`, `final`, `scheduled`*, `published`* (*futur) |
| `idea_status` | `new`, `saved`, `used`, `archived` |

---

## 3. Tables

### 3.1 Identité et entreprises

**`profiles`** — profil utilisateur (1-1 avec `auth.users`)
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | = `auth.users.id` |
| full_name | text | |
| platform_role | platform_role | défaut `user` ; modifiable uniquement par admin |
| default_organization_id | uuid FK | organisation active |
| status | text | `active` / `suspended` |
| locale | text | défaut `fr` |
| created_at, updated_at | timestamptz | |

**`organizations`** — l'entreprise cliente (le « tenant »)
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text | |
| status | org_status | |
| access_mode | access_mode | dérivé de l'abonnement ; `included` pour l'accompagnement |
| storage_used_bytes | bigint | mis à jour par trigger |
| stripe_customer_id | text unique | null si accès inclus |
| created_by | uuid FK profiles | |
| suspended_reason | text | |
| created_at, updated_at, deleted_at | | |

**`organization_members`**
| Colonne | Type | Notes |
|---|---|---|
| organization_id | uuid FK | PK composite |
| user_id | uuid FK | PK composite |
| role | org_role | |
| created_at | | |

**`brand_profiles`** — profil marketing & identité visuelle (1 par organisation)
| Colonne | Type | Notes |
|---|---|---|
| organization_id | uuid PK FK | |
| business_name | text | |
| sector | text | secteur d'activité |
| description | text | |
| products_services | jsonb | liste `{nom, description, prix?}` |
| target_audience | text | clientèle cible |
| marketing_goals | text[] | ex. notoriété, ventes, fidélisation |
| tone | text | ton rédactionnel (liste fermée : `warm`, `professional`, `dynamic`, `expert`, `premium`, `playful`) |
| tone_notes | text | précisions libres sur le ton |
| logo_path | text | chemin dans le bucket `brand` ; contrainte : doit commencer par `{organization_id}/` |
| colors | jsonb | `{primary, secondary, accent}` (hex) |
| social_networks | social_platform[] | réseaux utilisés |
| location | text | ville/zone (utile pour commerces locaux) |
| onboarding_completed_at | timestamptz | fin de l'assistant d'accueil |
| created_at, updated_at | | |

> Implémenté en Phase 3 (`20261208150000_brand_profiles.sql`). Écart volontaire par rapport à la conception initiale : `products_services` est un texte libre (plus simple à saisir), le logo est référencé par son chemin (`logo_path`) en attendant la table `media_assets` (Phase 6) ; `fonts` et `social_handles` sont repoussés. Le profil est créé automatiquement avec l'organisation ; seuls propriétaire et administrateurs d'une entreprise active peuvent le modifier.

### 3.2 Offres, abonnements, crédits

**`plans`** — offres commerciales (**aucun prix codé en dur**)
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | |
| code | text unique | `starter`, `pro`, `business`, `accompagnement`… |
| name, description | text | |
| price_cents | integer | null pour accès inclus |
| currency | text | `eur` |
| billing_interval | text | `month` (`year` possible plus tard) |
| monthly_credits | integer | |
| credit_rollover | text | `reset`, `accumulate`, `capped` |
| rollover_cap | integer | si `capped` |
| limits | jsonb | `{max_upload_mb, storage_gb, max_video_seconds, max_concurrent_jobs, daily_ai_ops, seats}` |
| features | jsonb | modules activés (ex. `video_studio: true`) |
| stripe_product_id, stripe_price_id | text | synchronisés par l'admin |
| is_public | boolean | affichée sur la page tarifs |
| is_active | boolean | |
| sort_order | integer | |
| created_at, updated_at | | |

**`subscriptions`**
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | |
| organization_id | uuid FK | une seule active à la fois (index unique partiel) |
| plan_id | uuid FK | |
| source | subscription_source | `stripe` ou `manual` (accompagnement) |
| status | subscription_status | |
| stripe_subscription_id | text unique | |
| current_period_start, current_period_end | timestamptz | |
| cancel_at_period_end | boolean | |
| granted_by | uuid FK profiles | pour `manual` |
| notes | text | |
| created_at, updated_at | | |

**`stripe_events`** — idempotence des webhooks (Phase 8)
| Colonne | Type | Notes |
|---|---|---|
| id | text PK | identifiant d'événement Stripe `evt_…` |
| type, livemode | | |
| organization_id | uuid FK | entreprise concernée (une fois traité) |
| received_at, processed_at | timestamptz | `processed_at` renseigné = traité, jamais rejoué |
| attempts, last_error | | erreurs de traitement (Stripe renvoie alors l'événement) |

Le corps de l'événement n'est **pas** conservé (données personnelles : nom, adresse) ; Stripe le garde 30 jours.

**`platform_settings`** — réglages de la plateforme, modifiables sans code (Phase 8)
| key | value jsonb | description |
|---|---|---|
| `signup_bonus_credits` | `30` | crédits offerts une seule fois à chaque nouvelle entreprise (0 = désactivé) |
| `stripe_portal_configuration` | `{test: {id, signature}, live: …}` | configuration du Portail client Stripe, créée par l'application |

**`credit_operation_costs`** — coût de chaque opération IA, **modifiable en admin**
| Colonne | Type | Notes |
|---|---|---|
| operation_key | text PK | `ideas.generate`, `post.generate`, `post.variants`, `hashtags.generate`, `image.ai_edit`, `image.generate`, `image.remove_bg`, `video.transcribe_per_min`, `video.render`… |
| label | text | libellé FR affiché |
| credits | integer CHECK ≥ 0 | |
| provider | text | `anthropic`, `fal`, `openai`… |
| model | text | ex. `claude-opus-5-5` |
| model_params | jsonb | effort, taille max, etc. |
| is_active | boolean | |
| updated_by, updated_at | | |

**`credit_wallets`** — solde courant (cache cohérent du grand livre)
| Colonne | Type | Notes |
|---|---|---|
| organization_id | uuid PK FK | |
| balance | integer | `CHECK (balance >= 0)` — crédits disponibles |
| reserved | integer | `CHECK (reserved >= 0)` — crédits bloqués en cours d'opération |
| updated_at | | |

**`credit_transactions`** — grand livre, **ajout seul**
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | |
| organization_id | uuid FK | |
| type | credit_tx_type | |
| amount | integer | positif = crédit, négatif = débit |
| balance_after | integer | |
| operation_key | text FK | |
| reservation_id | uuid | lie reserve → capture/release |
| idempotency_key | text | **unique** par (organization_id, type, idempotency_key) |
| job_id | uuid FK | |
| stripe_invoice_id | text | pour les attributions mensuelles (unique) |
| actor_id | uuid FK profiles | utilisateur ou admin |
| reason | text | obligatoire pour ajustements admin |
| created_at | | |

> **Implémenté en Phase 4** (`20261209090000_credits.sql`). Précision par rapport à la conception : chaque ligne du grand livre porte `amount` (variation du solde **disponible**) et `credits` (nombre de crédits concernés, toujours positif). `reserve` : amount −coût ; `capture` : amount 0 ; `release` : amount +coût. La somme des `amount` est donc toujours égale au solde disponible (vérifié par les tests). La consommation affichée au tableau de bord est la somme des `credits` des lignes `capture`. Le grand livre refuse toute modification (déclencheur), même du serveur. La capture et le remboursement passent par une fonction interne commune `credits_settle`.

**Fonctions SQL (`SECURITY DEFINER`, exécutables uniquement par `service_role`)**

| Fonction | Rôle |
|---|---|
| `credits_reserve(org, operation_key, idempotency_key, quantity default 1) → reservation_id` | Verrouille le portefeuille (`FOR UPDATE`), lit le coût en base, vérifie `balance >= coût`, déplace le coût de `balance` vers `reserved`, écrit `reserve`. Si la clé existe déjà, renvoie la réservation existante (pas de double débit). Erreur `INSUFFICIENT_CREDITS` sinon. |
| `credits_capture(reservation_id)` | Confirme le débit (`reserved -= coût`), écrit `capture`. Idempotente. |
| `credits_release(reservation_id, reason)` | Rembourse (`reserved -= coût`, `balance += coût`), écrit `release`. Idempotente. |
| `credits_grant(org, amount, type, reference, actor, reason)` | Attribution (abonnement, admin, achat). Unicité par facture Stripe. |
| `credits_expire_stale_reservations(older_than interval)` | Tâche planifiée (pg_cron, toutes les 15 min) : libère les réservations orphelines. |
| `credits_grant_period(org, plan, idempotency_key, stripe_invoice_id)` | Crédits du mois. Applique d'abord la règle de report de l'offre : `reset` (le reste expire), `accumulate`, `capped` (on garde au plus `rollover_cap − monthly_credits`, l'excédent est tracé en `expiry`). Une seule fois par clé et par facture. |
| `subscription_sync_stripe(org, plan, stripe_subscription_id, status, période, cancel_at_period_end, event_at)` | Enregistre l'état d'un abonnement Stripe ; ignore un événement plus ancien que le dernier appliqué ; clôt un accompagnement remplacé ; refuse qu'un abonnement change d'entreprise ; met à jour `organizations.access_mode`. |
| `subscription_assign_manual(org, plan_code, actor, notes)` / `subscription_end_manual(org)` | Accompagnement sans Stripe : crée l'abonnement `manual` et crédite le 1er mois immédiatement. |
| `credits_renew_manual_subscriptions()` | Tâche planifiée (pg_cron, toutes les heures) : renouvelle les périodes échues des accompagnements et crédite le mois, une seule fois par période. |
| `organization_refresh_access(org)` | `included` (accompagnement), `subscription` (Stripe actif / en retard), `none` après résiliation, `trial` conservé pour un compte jamais abonné. |

> **Implémenté en Phase 8** (`20261212090000_billing.sql`) : offres Essentiel 19 € / 150 crédits, Pro 39 € / 400, Business 79 € / 1 000 (report plafonné à 2 mois de crédits : 300 / 800 / 2 000), Accompagnement (non public, 400 crédits). Bonus d'inscription de 30 crédits par un déclencheur sur `organizations` (clé d'idempotence `signup_bonus`, entreprise passée en `trial`). Colonne `subscriptions.stripe_event_at`. 30 contrôles SQL (`009_billing.test.sql`).

### 3.3 Tâches et consommation IA

> **Implémenté en Phase 5** (`20261209140000_ai_generations.sql`) : `ai_generations` remplace `ai_usage_logs` pour les générations de texte (une ligne par demande : statut `pending`/`succeeded`/`failed`, clé d'idempotence unique par entreprise, réservation de crédits, demande et résultat, version des consignes, modèle réellement utilisé, jetons dont cache, coût estimé, crédits débités, durée, erreur). `ai_model_pricing` remplace `provider_pricing` (tarifs par million de jetons, lisibles par les administrateurs plateforme). Fonction `ai_recent_generations` (service uniquement) pour les limites de débit. `posts` reçoit `hook_options` (accroches proposées) et `generation_id`. `jobs` viendra avec le studio vidéo (Phase 7).

> **Complété en Phase 6** (`20261210150000_ai_images.sql`) : `ai_model_pricing.usd_per_image` (modèles facturés à l'image : fal.ai) ; 4 coûts d'opérations **provisoires** `image.remove_background` (2), `image.upscale` (1), `image.edit` (8), `image.generate` (8) ; `media_assets.generation_id` relie chaque image IA à sa génération (écrit par le serveur uniquement).

> **Phase 7** (`20261211090000_video.sql`) : `media_assets` accepte les vidéos (`kind = video`, bucket `videos`, `video/mp4`, 50 Mo max, `duration_seconds` obligatoire, origine `edit` seulement côté client) ; `video_projects` (titre, format, état du montage en JSON : clips, découpes, titre, logo, sous-titres ; rendu lié vérifié de la même entreprise) ; stockage privé `videos` (MP4 + miniatures JPEG, dossier par entreprise) ; `ai_model_pricing.usd_per_minute` ; opération `video.transcribe` (1 crédit **par minute commencée**, provisoire). Les vidéos d'origine ne sont jamais stockées. Les opérations d'image sont synchrones (moins d'une minute) : pas de file de travaux nécessaire.

**`jobs`** — file des opérations longues
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | |
| organization_id, user_id | uuid FK | |
| type | job_type | |
| status | job_status | |
| progress | smallint 0–100 | diffusé en temps réel |
| progress_message | text | « Assemblage des séquences… » |
| payload | jsonb | paramètres validés |
| result | jsonb | ex. `{output_asset_id}` |
| error_code, error_message | text | message FR affichable |
| attempts, max_attempts | smallint | relances automatiques |
| reservation_id | uuid | crédits réservés |
| idempotency_key | text unique | |
| locked_by, locked_at, heartbeat_at | | détection de worker planté |
| run_after | timestamptz | relance différée |
| created_at, started_at, finished_at | | |

**`ai_usage_logs`** — chaque appel fournisseur (suivi des coûts API)
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | |
| organization_id, user_id, job_id | | |
| operation_key | text | |
| provider, model | text | |
| input_tokens, output_tokens, cached_tokens | integer | texte |
| units | numeric | images, secondes audio… |
| cost_usd_estimated | numeric(10,5) | calculé à partir d'une table de tarifs fournisseurs |
| credits_charged | integer | |
| status | text | `success` / `error` |
| latency_ms | integer | |
| error_code | text | |
| created_at | | |

**`provider_pricing`** — tarifs fournisseurs (pour estimer `cost_usd`, modifiable en admin) : `provider`, `model`, `unit`, `price_usd`, `valid_from`.

### 3.4 Contenus

> **Implémenté en Phase 4** (`20261209100000_content.sql`) : `content_ideas` et `posts` (avec `finalized_at` tenu à jour automatiquement). `post_variants` et `post_media` viendront en Phase 5–6. Les membres d'une entreprise active créent et modifient les contenus ; pas de suppression définitive côté client (corbeille via `deleted_at`) ; l'auteur est renseigné automatiquement et ne peut pas être usurpé ; une publication ne peut être liée qu'à une idée de la même entreprise.

**`content_ideas`**
| id | organization_id | created_by | title | description | platform (social_platform) | format (content_format) | objective | hook (accroche) | creation_tip (recommandation) | status (idea_status) | is_favorite | generation_batch_id | ai_usage_log_id | created_at, updated_at, deleted_at |

**`posts`** — publications rédigées
| id | organization_id | created_by | idea_id (nullable) | platform | format | title (interne) | hook | body (description) | cta | hashtags text[] | status (post_status) | scheduled_for (futur) | published_at (futur) | external_post_id (futur) | created_at, updated_at, deleted_at |

**`post_variants`** — variantes rédactionnelles
| id | post_id | organization_id | label | hook | body | cta | hashtags | is_selected | created_at |

**`post_media`** — liaison publication ↔ médias
| post_id | media_asset_id | position |

### 3.5 Médias et studios

> **Implémenté en Phase 6** (`20261210120000_media.sql`) : `media_assets` (images ; `bucket` = `photos`, chemin `{organization_id}/{uuid}.{ext}` et vignette `{organization_id}/thumbs/{uuid}.jpg` dans `metadata.thumb_path` ; origine `upload` / `edit` créée par les membres, `ai`, `ai_generated` et `generation_id` réservés au serveur ; images IA en JPEG, ou PNG transparent pour le détourage ; formats JPEG/PNG/WEBP, 15 Mo max) et `photo_projects` (état d'édition en JSON : format, cadrage, retouches, texte, logo, gabarit). Fichiers liés obligatoirement de la même entreprise. Pas de suppression définitive côté client. `checksum_sha256`, `duration_seconds`, `expires_at` et `processing_status` viendront avec la vidéo (Phase 7).

**`media_assets`** — tout fichier stocké
| Colonne | Type | Notes |
|---|---|---|
| id | uuid PK | |
| organization_id | uuid FK | |
| kind | media_kind | |
| origin | media_origin | |
| bucket, storage_path | text | chemin `{organization_id}/{kind}/{uuid}.{ext}` |
| original_filename | text | |
| mime_type | text | type vérifié |
| size_bytes | bigint | |
| width, height | integer | |
| duration_seconds | numeric | vidéo/audio |
| checksum_sha256 | text | détection de doublons |
| parent_asset_id | uuid FK | version d'origine (authenticité : l'original est toujours conservé) |
| processing_status | text | `pending`, `ready`, `rejected` |
| ai_generated | boolean | transparence AI Act |
| metadata | jsonb | EXIF nettoyé, etc. |
| expires_at | timestamptz | fichiers temporaires (rendus intermédiaires) |
| created_by, created_at, deleted_at | | |

**`photo_projects`** — état d'édition d'un visuel
| id | organization_id | source_asset_id | output_asset_id | aspect_ratio (`1:1`, `4:5`, `9:16`, `1.91:1`) | edit_state jsonb (recadrage, réglages, calques texte/logo) | template_key | created_at, updated_at |

**`video_projects`** — montage simple
| id | organization_id | title | aspect_ratio (défaut `9:16`) | timeline jsonb (séquences, points d'entrée/sortie, transitions, titres, logo, style de sous-titres, musique future) | timeline_version | subtitles_enabled | output_asset_id | last_render_job_id | status | created_at, updated_at |

**`transcripts`** — sous-titres
| id | organization_id | media_asset_id | language | segments jsonb (`[{start, end, text}]`, modifiables par le client) | provider | created_at, updated_at |

### 3.6 Administration, sécurité, RGPD

**`audit_logs`** : id, actor_id, actor_role, organization_id, action (`admin.credits.grant`, `org.suspend`, `plan.update`, `auth.login`…), target_type, target_id, metadata jsonb, ip_hash, user_agent, created_at.

**`data_requests`** : id, organization_id, user_id, type (`export`, `deletion`), status, requested_at, scheduled_for (délai de grâce), completed_at, export_asset_id.

**`app_settings`** : key PK, value jsonb, updated_by, updated_at (ex. offre d'essai, limites globales, mode maintenance).

> **Implémenté en Phase 9** (`20261213090000_admin.sql`, `20261213100000_admin_lookup.sql`) : les réglages sont dans `platform_settings` (clé, valeur, auteur, date ; `signup_bonus_credits`, `usd_to_eur_rate`, `stripe_portal_configuration`). `is_platform_admin()` exige désormais une session en double authentification (`aal2`). Fonctions réservées au serveur (`service_role`) : `credits_adjust` (± avec motif, solde jamais négatif), `admin_overview`, `admin_ai_costs`, `admin_organizations`, `admin_organization_members`, `admin_staff`, `admin_user_by_email`. Les actions d'administration écrivent dans `audit_logs` (`credits.adjust`, `organization.suspend`, `plan.update`, `operation_cost.update`, `setting.update`, `platform_role.update`…). `data_requests` arrive en Phase 10. 18 contrôles SQL (`010_admin.test.sql`).

> **Implémenté en Phase 10** (`20261214090000_gdpr.sql`) : `data_requests` (export / suppression, empreinte de l'e-mail seulement, réservé au serveur) ; grand livre toujours en ajout seul, sauf l'effacement de l'auteur d'une écriture quand son compte est supprimé ; `media_purge_candidates` (corbeille de plus de 30 jours, hors fichiers encore utilisés par un visuel) ; `admin_storage_usage` (espace utilisé par espace de stockage et taille de la base) ; `rls_auto_enable` fermée aux visiteurs et aux clients. 9 contrôles SQL (`011_gdpr.test.sql`).

**Prévu pour plus tard (non créé au MVP)** : `social_accounts` (jetons OAuth chiffrés), `publication_schedules`, `post_metrics`, `invitations`.

---

## 4. Sécurité au niveau des lignes (RLS)

RLS **activé sur toutes les tables** du schéma `public`. Aucun accès n'est accordé par défaut : chaque migration accorde explicitement `SELECT` et les seules colonnes modifiables (`GRANT UPDATE (colonne)`) au rôle `authenticated`. Les colonnes sensibles (`platform_role`, `status`, `access_mode`…) ne sont donc modifiables que par le serveur.

**État :** migration `20261208120000_identity.sql` (profils, entreprises, membres, journal d'audit, création automatique à l'inscription) écrite, couverte par `supabase/tests/001_identity_rls.test.sql` (26 contrôles) et **appliquée sur le projet de recette** (isolation revérifiée sur la vraie base, accès anonyme refusé par l'API).

Fonctions d'aide (`SECURITY DEFINER`, `STABLE`, `search_path` fixé) :
```sql
-- Vrai si l'utilisateur courant est membre de l'organisation
create function public.is_org_member(org uuid) returns boolean ...
  select exists (select 1 from organization_members
                 where organization_id = org and user_id = (select auth.uid()));

-- Vrai si membre avec un rôle suffisant (owner/admin)
create function public.has_org_role(org uuid, roles org_role[]) returns boolean ...

-- Vrai si administrateur plateforme
create function public.is_platform_admin() returns boolean ...
```

| Table(s) | Lecture (SELECT) | Écriture |
|---|---|---|
| `profiles` | soi-même | soi-même, **sauf** `platform_role` et `status` (colonne protégée par trigger) |
| `organizations` | membres | owner/admin : nom uniquement ; statut/accès : serveur seulement |
| `organization_members` | membres de l'org | owner (MVP : géré par le serveur) |
| `brand_profiles`, `content_ideas`, `posts`, `post_variants`, `post_media`, `photo_projects`, `video_projects`, `transcripts`, `media_assets` | `is_org_member(organization_id)` | `is_org_member(organization_id)` et organisation `active` |
| `plans` | tout le monde : offres `is_active and is_public` | aucune (admin via serveur) |
| `subscriptions`, `credit_wallets`, `credit_transactions`, `jobs`, `ai_usage_logs` | membres de l'org (lecture seule) | **aucune depuis le client** — uniquement serveur (`service_role`) et fonctions SQL |
| `credit_operation_costs` | lecture publique (libellés et coûts affichés) | aucune |
| `stripe_events`, `audit_logs`, `provider_pricing`, `app_settings` | aucune | aucune (serveur uniquement) |
| `data_requests` | membres (leurs demandes) | création via serveur |

Les actions d'administration passent par des fonctions serveur qui vérifient `is_platform_admin()` + MFA, utilisent la clé `service_role` et écrivent systématiquement dans `audit_logs`.

### Storage (buckets privés)
| Bucket | Contenu | Taille max (défaut, ajustable par offre) | Types autorisés |
|---|---|---|---|
| `brand` | logos (créé en Phase 3) | 2 Mo | PNG, JPEG, WEBP (SVG écarté : risque de script) |
| `media` | photos, vidéos importées | images 20 Mo / vidéos 500 Mo | JPEG, PNG, WEBP, HEIC ; MP4, MOV, WEBM |
| `renders` | visuels et vidéos produits | — | écrit par le serveur/worker uniquement |
| `exports` | archives RGPD | — | serveur uniquement, URL signée courte |

Politique sur `storage.objects` : accès autorisé si le **premier segment du chemin** est un `organization_id` dont l'utilisateur est membre :
`(storage.foldername(name))[1]::uuid` → `is_org_member(...)`.

### Tests
Chaque politique est couverte par des tests SQL (`supabase/tests/`, lancés par `pnpm db:test` et en CI sur un Postgres 16 vierge) : utilisateur A vs B, utilisateur suspendu, tentative d'écriture sur les tables de crédits, tentative d'élévation de `platform_role`.

> À traiter en Phase 10 : à la suppression d'une entreprise, ses fichiers de stockage doivent être effacés via l'API Storage (Supabase bloque la suppression SQL directe des fichiers).

---

## 5. Index principaux
- `organization_members (user_id)`
- `(organization_id, created_at desc)` sur `content_ideas`, `posts`, `media_assets`, `credit_transactions`, `ai_usage_logs`, `jobs`
- `jobs (status, run_after) where status = 'queued'` — récupération rapide par le worker
- unique `credit_transactions (organization_id, type, idempotency_key)`
- unique `credit_transactions (stripe_invoice_id) where stripe_invoice_id is not null`
- unique `plans (stripe_product_id)`
- unique partiel `subscriptions (organization_id) where status in ('active','trialing','past_due')`

## 6. Données d'initialisation (seed)
- Offres **Essentiel / Pro / Business / Accompagnement** créées par la migration 009 avec vos choix (modifiables dans l'administration depuis la Phase 9).
- Table `credit_operation_costs` remplie avec une proposition de barème.
- Un compte administrateur créé par script à partir de votre e-mail (jamais en dur dans le code).

## 7. Sauvegardes et rétention
- Sauvegardes quotidiennes Supabase (plan Pro, 7 jours) ; PITR envisageable ensuite.
- `pg_dump` chiffré nocturne (GitHub Actions) vers un stockage objet UE séparé, conservé 30 jours.
- Copie hebdomadaire des buckets Storage (non couverts par les sauvegardes Supabase).
- Purge automatique : rendus temporaires (`expires_at`), journaux techniques > 12 mois, organisations supprimées après délai de grâce.
