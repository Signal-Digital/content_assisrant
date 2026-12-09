# ROADMAP — Planning de développement par phases

> Principe : une phase à la fois, validée par vous avant de passer à la suivante.
> À la fin de chaque phase : vérification, corrections, tests, documentation, compte rendu et liste de vos actions éventuelles.
> Les durées sont exprimées en **jours de développement effectifs** (estimation réaliste, hors temps d'attente de vos validations ou de vos accès).

| Phase | Contenu | Durée estimée | Accès requis de votre part avant de démarrer |
|---|---|---|---|
| 1 | Analyse et architecture | ✅ Ce document | — |
| 2 | Socle technique ✅ (en validation) | 2–3 j | Projet Supabase (staging), compte Vercel, compte Sentry |
| 3 | Authentification et entreprises | 3–4 j | Nom de domaine + Resend, Turnstile |
| 4 | Tableau de bord | 2 j | — |
| 5 | Générateur IA (idées + rédaction) | 4–5 j | Clé API Anthropic, Upstash |
| 6 | Studio photo | 5–7 j | Clé fournisseur images IA |
| 7 | Studio vidéo | 8–10 j | Clé transcription (le worker est testé dans l'environnement de développement) |
| 8 | Abonnements et crédits | 4–5 j | Compte Stripe (mode test) |
| 9 | Administration | 4–5 j | — |
| 10 | Tests, sécurité, mise en production | 4–6 j | Supabase production, serveur UE (Hetzner/Scaleway), Stripe live, textes légaux |
| **Total** | | **≈ 36–48 jours** (soit environ 2 à 3 mois calendaires selon le rythme des validations) | |

> Note : le moteur de crédits (réservation/capture) est posé dès la **Phase 5**, car toute opération IA doit être décomptée. La Phase 8 y branche Stripe et les attributions mensuelles. En attendant, des crédits de test seront attribués manuellement — **cela vous sera signalé comme provisoire**.

---

## Phase 1 — Analyse et architecture ✅
- Examen de l'environnement (dépôt vide, Node 22, FFmpeg 6 disponible pour les tests locaux).
- Architecture, dossiers, schéma de données, services, coûts, risques, planning.
- **Livrables** : README.md, ARCHITECTURE.md, DATABASE.md, ROADMAP.md, ENVIRONMENT.md.
- **Votre action** : relire et valider (ou demander des ajustements) ; trancher les décisions listées dans README.md.

## Phase 2 — Socle technique ✅
- Monorepo pnpm + Turborepo ; Next.js + TypeScript strict + Tailwind + shadcn/ui.
- Thème bleu nuit / blanc / turquoise, typographie, composants de base, mise en page avec navigation latérale (repliable, version mobile).
- Supabase CLI, première migration (tables d'identité, RLS, fonctions d'aide), génération des types.
- Clients Supabase (navigateur/serveur/admin), gestion d'erreurs, logs, Sentry, en-têtes de sécurité.
- CI GitHub Actions (lint, types, tests).
- **Vérification** : application qui démarre, déployée en preview sur Vercel, connectée à Supabase staging.

## Phase 3 — Authentification et gestion des entreprises ✅
- Inscription, connexion, déconnexion, mot de passe oublié / réinitialisation, confirmation e-mail, gestion de session.
- Création automatique de l'organisation ; assistant d'accueil en 4 étapes.
- Profil entreprise complet + identité visuelle (logo, couleurs, réseaux) ; page Paramètres (nom, mot de passe).
- Tests SQL d'isolation entre entreprises (43 vérifications, en CI).
- **Vérifié** : 13 parcours Playwright (ordinateur + mobile) contre Supabase réel, dont l'isolation Alice / Bruno via l'API Supabase.
- **Reporté** : e-mails en français (exige un SMTP personnalisé → Resend + domaine), captcha Turnstile (clés à créer), export / suppression RGPD (Phase 10).
- Les e-mails d'inscription et de réinitialisation ne sont pas testables automatiquement avec le SMTP par défaut de Supabase (adresses fictives refusées) : à tester manuellement avec une vraie adresse.

## Phase 4 — Tableau de bord ✅
- Cartes : crédits disponibles, dernières créations, idées recommandées, publications finalisées, abonnement, consommation de crédits (graphique 30 jours, avec tableau accessible).
- États vides pédagogiques et « premiers pas » pour les nouveaux clients.
- Base de données posée en avance pour les phases suivantes : offres, abonnements, **moteur de crédits complet** (réservation → capture / remboursement, idempotence, grand livre en ajout seul, libération des réservations orphelines), idées et publications.
- **Vérifié** : 78 contrôles SQL (dont 26 sur les crédits et 9 sur les contenus) ; 16 parcours Playwright contre Supabase réel, dont l'affichage de données réelles injectées et l'étanchéité entre entreprises.
- Aucune offre ni aucun coût n'est encore saisi : ils seront définis avec vous en Phase 8 (offres) et Phase 5 (coût de chaque opération IA). D'ici là, les comptes affichent 0 crédit et « Aucune offre ».

## Phase 5 — Générateur IA ✅
- Couche `packages/ai` : adaptateur Anthropic (SDK officiel), consignes versionnées (`PROMPT_VERSION`), sorties JSON validées par schéma, repli automatique côté serveur si le modèle décline, fiche entreprise mise en cache pour réduire le coût.
- Orchestration (`apps/web/src/features/generator/orchestrate.ts`) : journal « en cours » avec clé d'idempotence → limites de débit en base (5 demandes / minute / utilisateur, 200 / jour / entreprise ; pas d'Upstash) → réservation des crédits → appel Claude → enregistrement + débit définitif, ou remboursement intégral en cas d'échec. Jetons, coût estimé en dollars, durée et modèle réellement utilisé sont journalisés (`ai_generations`).
- Pages : **Idées** (5 idées par génération, favoris, archivage, « Rédiger cette idée »), **Rédaction** (réseau, format, objectif, longueur, sujet), **éditeur** (3 accroches au choix, texte, appel à l'action, hashtags, aperçu, compteur de caractères par réseau, copier, brouillon / finalisée, suppression), **Bibliothèque** (recherche, filtres statut et réseau).
- Coûts **provisoires** en base : idées 2 crédits, publication 3 crédits, modèle `claude-sonnet-5-5` (effort moyen ; choisi par le client, Opus 5.5 disponible par simple réglage). Modifiables sans toucher au code ; grille définitive à valider avec vous à partir des coûts réels mesurés.
- **Vérifié en local** avec un fournisseur **factice déclaré** (`E2E_FAKE_AI=1`, refusé sur Vercel) : 22 parcours Playwright contre Supabase réel, dont débit de 2 crédits, double envoi payé une seule fois, panne remboursée, solde insuffisant bloqué, publication inaccessible à une autre entreprise.
- **Vérifié en ligne le 2026-12-08** avec le vrai Claude Sonnet 5.5 sur https://contentassisrant-web.vercel.app (`pnpm --filter web test:e2e:live`) : 5 idées en 13 s pour 0,017 $ ; une publication complète en 6 s pour 0,009 $ (premiers appels, sans réutilisation du cache). Crédits débités correctement.

## Phase 6 — Studio photo ✅
- **Fait** — import multiple (JPEG, PNG, WEBP, **HEIC d'iPhone** converti dans le navigateur), orientation corrigée, réduction à 4 096 px, **métadonnées retirées** (position GPS, appareil) ; photo d'origine toujours conservée, chaque visuel est un nouveau fichier.
- **Fait** — éditeur : formats 1:1, 4:5, 9:16, 1,91:1 ; cadrage à la souris / au doigt, zoom ; luminosité, contraste, couleurs, netteté ; amélioration automatique (histogramme) ; comparaison avec l'original ; texte (position, taille, police, bandeau / encadré, couleurs de la marque) ; logo (position, taille) ; 4 gabarits aux couleurs de la marque ; reprise d'un visuel enregistré ; téléchargement JPEG pleine résolution. Traitement dans le navigateur : aucun coût serveur.
- **Fait** — outils IA (fal.ai, paiement à l'usage) : **Détourer** (PNG transparent), **Améliorer la résolution** (refusé sans débit au-delà de 2 048 px), **Retoucher** par instruction, **Créer une image** à partir d'une description. Coût et solde affichés, débit seulement en cas de succès, résultat enregistré comme nouvelle image marquée **« Généré par IA »** (mention reprise sur les visuels qui en dérivent).
- Base : `media_assets`, `photo_projects`, stockage privé `photos` ; migration 007 (tarif par image, coûts des opérations d'image, lien image ↔ génération) — 18 contrôles SQL.
- **Vérifié** : 12 parcours Playwright du studio (dont 7 pour l'IA avec fournisseur factice : débit, remboursement sur échec, blocage si solde insuffisant, refus de l'agrandissement inutile, chaîne création → retouche, visuel issu d'une image IA) et **4 appels réels à fal.ai sur www.getbrio.fr** :

  | Opération | Modèle | Durée mesurée | Coût estimé (tarif public) | Crédits (provisoires) |
  |---|---|---|---|---|
  | Créer une image (4:5) | `fal-ai/nano-banana-2` | 9,6 s | 0,080 $ | 8 |
  | Retoucher | `fal-ai/nano-banana-2/edit` | 9,1 s | 0,080 $ | 8 |
  | Détourer | `fal-ai/bria/background/remove` | 3,5 s | 0,018 $ | 2 |
  | Améliorer la résolution (1 200 → 4 096 px) | `fal-ai/recraft/upscale/crisp` | 5,6 s | 0,004 $ | 1 |

- Coûts en crédits **provisoires** (repère : 1 crédit ≈ 0,01 $ de coût API), à fixer avec les offres en Phase 8.
- Les fichiers mis à la corbeille restent stockés ; leur purge automatique est prévue en Phase 10.

## Phase 7 — Studio vidéo ✅
- **Choix validé avec vous** : montage **dans le navigateur** (WebCodecs, bibliothèque Mediabunny) plutôt qu'un serveur FFmpeg. Raison : la formule gratuite de Supabase refuse les fichiers de plus de 50 Mo ; le serveur vidéo aurait coûté ≈ 35 €/mois dès maintenant. Ici : **0 € de frais fixes**, les vidéos d'origine ne quittent jamais l'appareil (meilleur pour la vie privée), seule la vidéo finale (≤ 50 Mo) est stockée.
- **Fait** — projets vidéo : jusqu'à 10 clips (MP4, MOV, WEBM), découpe début/fin, ordre, son coupé par clip ; formats 9:16, 1:1, 4:5, 16:9 ; cadrage « image entière sur fond flou » ou « remplir » ; fondus entre les clips ; titre d'ouverture aux couleurs de la marque ; logo ; aperçu avec lecture ; export MP4 H.264 + AAC (lisible partout), débit calculé pour rester sous 50 Mo, 3 minutes maximum.
- **Fait** — sous-titres automatiques (ElevenLabs Scribe via fal.ai) : seule la bande-son compressée est envoyée ; découpage en sous-titres courts et lisibles ; relecture et correction ; 3 styles ; alerte si le montage change après la transcription. **1 crédit par minute commencée (provisoire)**.
- Les fichiers d'origine sont gardés dans l'espace privé du navigateur pour rouvrir un projet ; sur un autre appareil, il suffit de les resélectionner.
- Base : migration 008 (`video_projects`, vidéos dans `media_assets`, stockage privé `videos`, tarif à la minute) — 13 contrôles SQL.
- **Vérifié** : 4 parcours Playwright (import, refus d'un fichier non vidéo, découpe, ordre, réouverture, resélection, sous-titres avec débit d'un crédit, correction, export réel vérifié avec ffprobe : H.264 + AAC, 1080×1920, durée exacte, étanchéité entre entreprises jusqu'aux fichiers) et **test en ligne sur www.getbrio.fr** avec la vraie transcription : texte français exact, 0,8 s, **0,0014 $** pour 11 s de vidéo.
- **Limites connues** : appareil récent nécessaire (iPhone sous iOS 26+, Chrome/Edge récents) ; garder l'onglet ouvert pendant l'export ; les vidéos HEVC d'iPhone ne se lisent pas dans Chrome sous Windows sans décodeur matériel (message explicatif affiché). Un rendu serveur pourra être ajouté quand les abonnements financeront l'hébergement.

## Phase 8 — Abonnements et crédits ✅
- **Vos choix** : Essentiel 19 € / 150 crédits, Pro 39 € / 400, Business 79 € / 1 000 par mois ; **30 crédits offerts** à l'inscription (une fois par entreprise, sans carte) ; crédits non utilisés **reportés dans la limite d'un mois** (soldes plafonnés à 300 / 800 / 2 000 à chaque recharge) ; **franchise en base de TVA** : prix nets, mention « TVA non applicable, art. 293 B du CGI » sur la page et sur les factures.
- **Fait** — migration 009 : offres, réglage `signup_bonus_credits` en base, `stripe_events`, crédits du mois avec report plafonné (l'excédent expiré reste visible dans l'historique), accompagnement sans Stripe (crédits mensuels par tâche planifiée pg_cron), libération automatique des réservations orphelines (toutes les 15 min) — 30 contrôles SQL.
- **Fait** — Stripe côté serveur : produits et prix créés automatiquement à partir de la base (un changement de tarif crée un nouveau prix), client Stripe unique par entreprise, **Checkout** (page de paiement hébergée par Stripe, en français), **Portail client** configuré par l'application (carte, factures, hausse d'offre immédiate au prorata avec la différence de crédits, baisse en fin de période, résiliation en fin de période).
- **Fait** — webhook `/api/stripe/webhook` : signature vérifiée, chaque événement traité une seule fois, événements en retard ignorés, crédits une seule fois par facture, refus d'un événement qui viserait l'entreprise d'un autre client.
- **Fait** — page **Abonnement et crédits** : situation, offres, coût de chaque action, historique des crédits, factures téléchargeables ; seuls propriétaire et administrateurs peuvent payer.
- **Vérifié en local** : 7 parcours Playwright avec des webhooks **signés localement** au format Stripe (bonus, signature refusée, souscription, double envoi, renouvellement plafonné, paiement échoué, changement d'offre, événement en retard, résiliation, hausse d'offre, tentative sur une autre entreprise) ; 6 tests unitaires de lecture des événements ; toute la suite (45 parcours) repasse.
- **Vérifié en ligne le 2026-12-08 avec le vrai Stripe (mode test)** sur www.getbrio.fr (`e2e/live-stripe.spec.ts`) : « Choisir Pro » ouvre une vraie page Stripe Checkout (prix 39 € créé automatiquement, mention 293 B sur le client) ; « Gérer mon abonnement » ouvre le vrai Portail client (prix des 3 offres et configuration créés) ; paiement accepté → 30 + 400 crédits ; renouvellement un mois plus tard (horloge de test) → solde plafonné à 800 ; hausse vers Business → +600 crédits ; carte refusée → « Paiement en retard » ; résiliation → plus d'abonnement, crédits conservés. 20 webhooks réels reçus, tous traités, aucune erreur.
- **Reste pour le lancement (Phase 10)** : activer le compte Stripe en mode réel (SIRET, IBAN), recréer le webhook et les clés en mode live, liens vers les pages légales dans le portail.

## Phase 9 — Administration ✅
- **Accès** : lien « Administration » visible uniquement par l'équipe Brio. Rôle `admin` (tout gérer) ou `support` (consultation seule). **Double authentification obligatoire** (application d'authentification : Google Authenticator, 1Password…), activée au premier accès et redemandée à chaque connexion ; vérifiée côté serveur **et** dans la base (un administrateur sans double authentification ne voit que sa propre entreprise).
- **Vue d'ensemble** : revenu mensuel récurrent, marge estimée (revenu − coût IA converti en euros, hors frais Stripe et hébergement), entreprises, clients actifs, accompagnements, paiements en retard, coût IA et crédits consommés sur 30 jours.
- **Entreprises** : recherche, fiche (solde, abonnement, membres avec double authentification et dernière connexion, historique des crédits) ; ajustement de crédits ± avec motif obligatoire (jamais en négatif) ; accès « accompagnement » sans paiement ; suspension d'une entreprise (l'IA et les modifications sont bloquées) ou d'un utilisateur, réactivation.
- **Offres** : création et modification (prix, crédits, plafond du report, visibilité, ordre) ; Stripe suit automatiquement au prochain paiement.
- **Coûts et IA** : prix en crédits de chaque action (modifiable, avec le coût réel moyen à côté), coût par fournisseur / modèle / action, clients les plus coûteux, tarifs des modèles.
- **Équipe** (rôles), **Réglages** (crédits offerts à l'inscription, taux dollar → euro), **Journal** : chaque action d'administration est tracée (qui, quoi, avant / après, adresse IP chiffrée).
- Base : migrations 010 et 011 (statistiques calculées dans la base, ajustement de crédits, recherche d'utilisateur par e-mail), toutes réservées au serveur — 18 contrôles SQL + 3 dans les tests d'isolation.
- **Vérifié** : 6 parcours Playwright contre Supabase réel, avec une **vraie double authentification** (code calculé comme une application, mauvais code refusé, code redemandé à la connexion suivante), crédits ±, accompagnement, suspension qui bloque réellement la génération d'idées, offres, coûts, réglages, rôle support ; toute la suite (51 parcours), les tests SQL et unitaires repassent.
- **Vérifié en ligne le 2026-12-08** : premier compte administrateur activé sur www.getbrio.fr avec une vraie application d'authentification (double authentification validée, session sécurisée confirmée en base).
- **Non fait volontairement** : le choix du modèle Claude par action reste en lecture seule dans l'admin, car un changement de modèle ne peut pas être testé ici sans clé Anthropic ; il se fait en base par l'équipe technique après un test réel.

## Phase 10 — Tests, sécurité, mise en production (terminée le 2026-12-09, quelques vérifications reportées)
- Revue de sécurité complète, tests de charge légers, revue RLS, dépendances à jour.
- Export / suppression RGPD, purge automatique, sauvegardes externes testées (restauration réelle).
- Environnement de production économique, monitoring et alertes.
- Pages légales (fournies/validées par vous), checklist de lancement (`LAUNCH_CHECKLIST.md`).

**Fait et vérifié (2026-12-08)**
- **Base de test séparée** `brio-tests` : tous les tests y tournent ; garde-fou qui refuse la base du site en ligne. Cause : une offre de test était apparue dans l'administration réelle (corrigé avec votre accord, offres de test retirées).
- **Sécurité** : aucune faille connue dans les dépendances ; politique de sécurité du contenu (CSP) active, en-tête COOP ; revue des fonctions de la base (chemin figé, appel réservé au serveur) ; conseiller Supabase traité. Import des photos iPhone passé sur la version de la bibliothèque compatible CSP. Correction d'un défaut réel : un gabarit choisi avant le chargement du logo l'omettait.
- **RGPD** : « Télécharger mes données » (fichier complet, liens vers les fichiers valables 7 jours), « Supprimer mon compte » (mot de passe + SUPPRIMER ; abonnement Stripe arrêté, fichiers, entreprise et compte effacés), registre des demandes sans e-mail en clair, corbeille vidée automatiquement après 30 jours. Migration 012 — 9 contrôles SQL ; 5 parcours Playwright.
- **Pages légales** : mentions légales, conditions générales, confidentialité et cookies, rédigées d'après le fonctionnement réel ; liens sur l'accueil, l'inscription et la connexion, et dans le portail Stripe. Vos informations (SIRET, adresse…) restent à compléter dans `apps/web/src/config/legal.ts`.
- **Alerte d'espace** dans l'administration (offre gratuite : 1 Go de fichiers, 500 Mo de base).
- Toute la suite repasse : 56 parcours Playwright, tests SQL et unitaires.

**Fait et vérifié (2026-12-09)**
- **Informations légales** renseignées (Giovani Zunino EI, nom commercial Brio, SIRET, adresse, contact) : plus aucun « à compléter » sur les trois pages.
- **Sauvegarde nocturne** : première copie réussie avec restauration réelle et comptage identique ; phrase de chiffrement conservée hors de GitHub.
- **Vidage de la corbeille** : `CRON_SECRET` en place ; chaque exécution est désormais enregistrée (table `cron_runs`, migration 013) et affichée dans l'administration. Première exécution nocturne à confirmer le 10 décembre.
- **Correctif** : une variable d'environnement invalide faisait tomber tout le serveur (erreur 500) ; elle est maintenant ignorée et signalée, seul le module concerné échoue.
- **E-mails** : Resend (offre gratuite, Irlande), domaine signal-digital.fr vérifié chez IONOS, SMTP branché sur Supabase Auth, 13 modèles en français aux couleurs de Brio (`supabase/email-templates/apply.py`). Inscription et mot de passe oublié testés en réel : reçus en boîte de réception.
- **Stripe en mode réel** : compte activé, clé « accès complet sauf opérations sensibles » (aucune sortie d'argent possible), webhook live (6 événements). Produits, prix et portail créés automatiquement au premier paiement.
- **Anti-robot Turnstile** sur inscription, connexion et mot de passe oublié, vérifié par Supabase (connexion sans jeton refusée en ligne).
- Suppression de compte testée en réel sur le site en ligne. Suite complète : 57 parcours Playwright, 62 tests unitaires, tests SQL ; aucune faille connue dans les dépendances.

**Reporté (sans coût aujourd'hui)** : premier vrai paiement (au premier client), Vercel Pro et Supabase Pro (dès les premiers revenus), suivi des erreurs (Sentry, gratuit) et tests de charge légers (après le lancement), relecture juridique, accords de traitement des données (DPA) et plafonds de dépense IA (vos actions, voir `LAUNCH_CHECKLIST.md`).

---

## Après le MVP (architecture déjà prête)
Publication automatique et OAuth réseaux sociaux · calendrier éditorial · statistiques des publications · collaboration (invitations, rôles) · éditeur vidéo avancé · packs de crédits ponctuels · facturation annuelle · application mobile (PWA).
