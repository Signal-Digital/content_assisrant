#!/usr/bin/env python3
"""Applique les migrations manquantes à un projet Supabase via l'API de gestion.

Usage : python3 supabase/scripts/apply-remote.py <project_ref>
Le jeton d'accès (sbp_…) est fourni par la variable SUPABASE_ACCESS_TOKEN
(dans l'environnement de développement cloud, il est injecté par le proxy).
Chaque migration est appliquée dans une transaction et enregistrée dans
supabase_migrations.schema_migrations (format compatible avec la CLI Supabase).
"""
import json, os, pathlib, sys, urllib.request

ref = sys.argv[1]
root = pathlib.Path(__file__).resolve().parent.parent
token = os.environ.get("SUPABASE_ACCESS_TOKEN", "proxy-injected")


def query(sql: str):
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{ref}/database/query",
        data=json.dumps({"query": sql}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Erreur {e.code} : {e.read().decode()[:2000]}")


def lit(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


query("""
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key, statements text[], name text
);""")
applied = {row["version"] for row in query("select version from supabase_migrations.schema_migrations") or []}

for path in sorted((root / "migrations").glob("*.sql")):
    version, _, name = path.stem.partition("_")
    if version in applied:
        print(f"= déjà appliquée : {path.name}")
        continue
    sql = path.read_text()
    query(
        "begin;\n" + sql + "\n"
        f"insert into supabase_migrations.schema_migrations (version, name, statements) "
        f"values ({lit(version)}, {lit(name)}, array[{lit(sql)}]);\ncommit;"
    )
    print(f"✓ appliquée : {path.name}")
