# Liste de contrôle du lancement — Brio

Chaque ligne est cochée seulement quand elle a été **vérifiée** (pas seulement codée).
« Vous » = le propriétaire du service ; « Claude » = l'assistant de développement.

## 1. Informations légales (vous)
- [x] Remplir `apps/web/src/config/legal.ts` : nom ou raison sociale, forme juridique, SIRET, adresse, responsable de la publication, e-mail de contact, date d'entrée en vigueur. Tant qu'un champ manque, les pages affichent « [à compléter] ».
- [ ] Relire les pages `/mentions-legales`, `/conditions`, `/confidentialite` (modèles rédigés d'après le fonctionnement réel du service ; une relecture par un juriste est conseillée).
- [ ] Vérifier les adresses des hébergeurs (Vercel, Supabase) et les garanties de transfert hors UE de chaque sous-traitant (Vercel, Stripe, Anthropic, fal.ai).
- [x] Accords de traitement des données : DPA Supabase accepté (9 décembre 2026) ; Vercel, Stripe, Anthropic et fal.ai : inclus dans leurs conditions.

## 2. Sécurité
- [x] Aucune faille connue dans les dépendances (`pnpm audit --prod`).
- [x] Politique de sécurité du contenu (CSP) active : les 55 parcours repassent avec (2026-12-08).
- [x] Fonctions de base de données : chemin de recherche figé, appel réservé au serveur (revue du 2026-12-08).
- [x] Conseiller de sécurité Supabase traité (fonction `rls_auto_enable` fermée).
- [ ] Protection contre les mots de passe divulgués (HaveIBeenPwned) : disponible avec Supabase Pro → à activer au passage en Pro.
- [x] Captcha Cloudflare Turnstile (mode Managed, getbrio.fr + www) sur inscription / connexion / mot de passe oublié ; vérifié par Supabase Auth (connexion sans jeton refusée en ligne le 9 décembre 2026). Les vérifications de mot de passe d'un utilisateur connecté passent par la clé serveur.
- [ ] Double authentification de l'administrateur : prévoir un second appareil (Supabase ne propose pas de codes de secours).

## 3. Données et sauvegardes
- [x] Base de test séparée (`brio-tests`) : les tests ne touchent plus jamais la base du site en ligne (garde-fou dans le code).
- [x] Sauvegarde nocturne chiffrée (GitHub Actions) : secrets ajoutés, première sauvegarde réussie le 9 décembre 2026 avec restauration complète vérifiée (comptage des lignes identique).
- [x] Conserver la phrase `BACKUP_PASSPHRASE` hors de GitHub (gestionnaire de mots de passe) : sans elle, les sauvegardes sont illisibles.
- [x] Vidage de la corbeille (Vercel Cron) : `CRON_SECRET` en place, première exécution réussie le 10 décembre 2026 à 04:22 UTC (visible dans Administration).
- [ ] Alerte d’espace dans l'administration (fichiers 1 Go, base 500 Mo sur l'offre gratuite).
- [ ] Les fichiers (photos, vidéos, logos) ne sont pas dans la sauvegarde nocturne de la base : à ajouter au passage à Supabase Pro (sauvegardes incluses) ou par une copie du stockage.

## 4. E-mails
- [x] Compte Resend (offre gratuite, région Irlande) + domaine **signal-digital.fr** vérifié (DNS chez IONOS : DKIM `resend._domainkey`, MX et SPF sur `send`). Choix : e-mails envoyés depuis l'adresse de l'agence.
- [x] SMTP Resend configuré dans Supabase Auth (expéditeur « Brio <contact@signal-digital.fr> », 30 e-mails/heure) ; 13 modèles en français (`supabase/email-templates/apply.py`) ; test réel d'inscription et de mot de passe oublié réussi le 9 décembre 2026 (boîte de réception, pas en spam).
- [x] Adresse de contact contact@signal-digital.fr (boîte réelle de l'agence ; les réponses aux e-mails de Brio y arrivent).

## 5. Paiement (Stripe)
- [x] Compte Stripe activé en mode réel (entreprise individuelle, SIRET, IBAN, libellé GETBRIO.FR, double authentification).
- [x] Clé live (accès complet sauf opérations sensibles : aucune sortie d'argent possible) et webhook live (6 événements, API 2026-11-18.endive) sur Vercel, Production uniquement.
- [ ] Premier vrai paiement : reporté au premier client (abonnement actif, crédits ajoutés, webhook reçu à vérifier ce jour-là), ainsi que la suppression d'un compte ayant un abonnement réel.
- [ ] Liens vers les conditions et la confidentialité dans le portail client Stripe (ajoutés automatiquement sur une adresse https).
- [ ] Passer à Vercel Pro le jour où les paiements réels démarrent (l'offre Hobby interdit l'usage commercial).

## 6. Exploitation
- [ ] Supabase : passer à Pro dès les premiers clients payants (sauvegardes quotidiennes, pas de mise en pause, protection des mots de passe).
- [x] Plafonds de dépense : crédits prépayés et recharge automatique désactivée chez Anthropic et fal.ai (9 décembre 2026) ; la dépense maximale est le solde chargé.
- [ ] Clé d'accès Supabase `brio-claude` : la supprimer ou la renouveler après le lancement (elle expire au bout de 30 jours).

## 7. Référencement
- [x] robots.txt, plan du site et aperçu de partage en ligne (espaces privés exclus).
- [x] Google Search Console : domaine getbrio.fr vérifié (enregistrement TXT chez OVH) et plan du site `https://www.getbrio.fr/sitemap.xml` envoyé (9 décembre 2026).
- [ ] Vérifier sous quelques jours que le plan du site est « Opération effectuée » et que les pages apparaissent dans « Pages ».
