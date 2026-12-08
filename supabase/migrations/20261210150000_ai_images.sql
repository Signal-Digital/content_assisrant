-- Phase 6 (partie B) : opérations d'image par IA (fal.ai).
-- Les modèles d'image sont facturés à l'image et non au jeton : on ajoute un tarif
-- par image à ai_model_pricing (0 pour les modèles de texte).

alter table public.ai_model_pricing
  add column usd_per_image numeric(10, 4) not null default 0 check (usd_per_image >= 0);

-- Tarifs publics fal.ai relevés en 2026-12 (USD par image, sortie 1K). Modifiables en admin.
insert into public.ai_model_pricing
  (model, provider, input_usd_per_mtok, output_usd_per_mtok, cache_read_usd_per_mtok,
   cache_write_usd_per_mtok, usd_per_image)
values
  ('fal-ai/bria/background/remove', 'fal', 0, 0, 0, 0, 0.0180),
  ('fal-ai/recraft/upscale/crisp',  'fal', 0, 0, 0, 0, 0.0040),
  ('fal-ai/nano-banana-2/edit',     'fal', 0, 0, 0, 0, 0.0800),
  ('fal-ai/nano-banana-2',          'fal', 0, 0, 0, 0, 0.0800)
on conflict (model) do nothing;

-- Coûts en crédits : VALEURS PROVISOIRES (repère : environ 1 crédit pour 0,01 $ de coût API),
-- à valider avec le client avant toute mise en vente (Phase 8).
insert into public.credit_operation_costs (operation_key, label, credits, provider, model, model_params)
values
  ('image.remove_background', 'Détourage d''une photo (suppression du fond)', 2, 'fal',
   'fal-ai/bria/background/remove', '{}'),
  ('image.upscale', 'Amélioration de la résolution d''une photo', 1, 'fal',
   'fal-ai/recraft/upscale/crisp', '{}'),
  ('image.edit', 'Retouche d''une photo par instruction', 8, 'fal',
   'fal-ai/nano-banana-2/edit', '{"resolution": "1K"}'),
  ('image.generate', 'Création d''une image par IA', 8, 'fal',
   'fal-ai/nano-banana-2', '{"resolution": "1K"}')
on conflict (operation_key) do nothing;

-- Les images produites par l'IA peuvent être des PNG transparents (détourage) : déjà
-- autorisé par la contrainte de type MIME de media_assets (jpeg, png, webp).

-- Traçabilité : quelle génération IA a produit ce fichier (écrit par le serveur seulement).
alter table public.media_assets
  add column generation_id uuid references public.ai_generations (id) on delete set null;
