# Liste de contrôle du lancement — Brio

Chaque ligne est cochée seulement quand elle a été **vérifiée** (pas seulement codée).
« Vous » = le propriétaire du service ; « Claude » = l'assistant de développement.

## 1. Informations légales (vous)
- [x] Remplir `apps/web/src/config/legal.ts` : nom ou raison sociale, forme juridique, SIRET, adresse, responsable de la publication, e-mail de contact, date d'entrée en vigueur. Tant qu'un champ manque, les pages affichent « [à compléter] ».
- [ ] Relire les pages `/mentions-legales`, `/conditions`, `/confidentialite` (modèles rédigés d'après le fonctionnement réel du service ; une relecture par un juriste est conseillée).
- [ ] Vérifier les adresses des hébergeurs (Vercel, Supabase) et les garanties de transfert hors UE de chaque sous-traitant (Vercel, Stripe, Anthropic, fal.ai).
- [ ] Signer / accepter les accords de traitement des données (DPA) proposés par Supabase, Vercel, Stripe, Anthropic, fal.ai.

## 2. Sécurité
- [x] Aucune faille connue dans les dépendances (`pnpm audit --prod`).
- [x] Politique de sécurité du contenu (CSP) active : les 55 parcours repassent avec (2026-12-08).
- [x] Fonctions de base de données : chemin de recherche figé, appel réservé au serveur (revue du 2026-12-08).
- [x] Conseiller de sécurité Supabase traité (fonction `rls_auto_enable` fermée).
- [ ] Protection contre les mots de passe divulgués (HaveIBeenPwned) : disponible avec Supabase Pro → à activer au passage en Pro.
- [ ] Captcha Cloudflare Turnstile sur inscription / connexion / mot de passe oublié (clés à créer).
- [ ] Double authentification de l'administrateur : prévoir un second appareil (Supabase ne propose pas de codes de secours).

## 3. Données et sauvegardes
- [x] Base de test séparée (`brio-tests`) : les tests ne touchent plus jamais la base du site en ligne (garde-fou dans le code).
- [x] Sauvegarde nocturne chiffrée (GitHub Actions) : secrets ajoutés, première sauvegarde réussie le 9 décembre 2026 avec restauration complète vérifiée (comptage des lignes identique).
- [x] Conserver la phrase `BACKUP_PASSPHRASE` hors de GitHub (gestionnaire de mots de passe) : sans elle, les sauvegardes sont illisibles.
- [ ] Vidage de la corbeille (Vercel Cron) : ajouter `CRON_SECRET` sur Vercel, vérifier la première exécution.
- [ ] Alerte d’espace dans l'administration (fichiers 1 Go, base 500 Mo sur l'offre gratuite).
- [ ] Les fichiers (photos, vidéos, logos) ne sont pas dans la sauvegarde nocturne de la base : à ajouter au passage à Supabase Pro (sauvegardes incluses) ou par une copie du stockage.

## 4. E-mails
- [ ] Compte Resend + domaine getbrio.fr vérifié (enregistrements DNS chez OVH).
- [ ] SMTP Resend configuré dans Supabase Auth ; modèles d'e-mails en français ; test réel d'inscription et de mot de passe oublié.
- [ ] Adresse de contact (ex. contact@getbrio.fr) qui reçoit vraiment les messages.

## 5. Paiement (Stripe)
- [ ] Activer le compte Stripe en mode réel (identité, SIRET, IBAN).
- [ ] Clés live et webhook live sur Vercel (Production uniquement), test d'un vrai paiement puis remboursement.
- [ ] Liens vers les conditions et la confidentialité dans le portail client Stripe (ajoutés automatiquement sur une adresse https).
- [ ] Passer à Vercel Pro le jour où les paiements réels démarrent (l'offre Hobby interdit l'usage commercial).

## 6. Exploitation
- [ ] Supabase : passer à Pro dès les premiers clients payants (sauvegardes quotidiennes, pas de mise en pause, protection des mots de passe).
- [ ] Plafonds de dépense configurés chez Anthropic et fal.ai.
- [ ] Clé d'accès Supabase `brio-claude` : la supprimer ou la renouveler après le lancement (elle expire au bout de 30 jours).
