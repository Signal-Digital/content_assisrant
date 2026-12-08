# Worker média (Phase 7)

Service Docker avec FFmpeg chargé des opérations longues : rendu vidéo 9:16, sous-titres,
traitements d'images IA. Il récupère les tâches dans la table `jobs` de Supabase et
publie leur progression en temps réel.

Non développé : en Phase 7, le montage a été fait dans le navigateur (0 € de frais fixes, voir ROADMAP.md).
Ce worker reste prévu pour un rendu serveur, quand les abonnements financeront l'hébergement.
