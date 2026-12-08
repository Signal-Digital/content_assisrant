# Scripts base de données

| Script | Rôle |
|---|---|
| `test-local.sh` | Applique les migrations sur un Postgres vierge et lance les tests d'isolation (`pnpm db:test`). |
| `local-stubs.sql` | Reproduit le minimum de Supabase (rôles, `auth.uid()`) pour les tests locaux. Ne jamais l'appliquer sur Supabase. |
| `apply-remote.py <ref>` | Applique les migrations manquantes à un projet Supabase via l'API de gestion (jeton `sbp_…` dans `SUPABASE_ACCESS_TOKEN`). |

Régénérer les types TypeScript après une migration :

```bash
curl -s -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  "https://api.supabase.com/v1/projects/<ref>/types/typescript?included_schemas=public" \
  | python3 -c 'import json,sys;print("// Fichier généré depuis la base Supabase — ne pas modifier à la main.\n" + json.load(sys.stdin)["types"])' \
  > apps/web/src/lib/supabase/database.types.ts
```
