-- Choix du client (Phase 5) : Claude Sonnet 5.5 pour démarrer (deux fois moins cher qu'Opus 5.5).
-- Réglage modifiable à tout moment sans changer le code.
update public.credit_operation_costs
  set model = 'claude-sonnet-5-5'
  where operation_key in ('ideas.generate', 'post.generate') and model = 'claude-opus-5-5';
