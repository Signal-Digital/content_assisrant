import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { publicEnv } from "@/lib/env";
import { requireServerEnv } from "@/lib/env.server";

/**
 * Client Supabase « administrateur » : contourne les règles RLS.
 * À n'utiliser QUE dans du code serveur qui a déjà vérifié les droits de l'appelant
 * (webhooks, tâches techniques, actions d'administration journalisées).
 */
export function createAdminClient() {
  return createClient<Database>(publicEnv().NEXT_PUBLIC_SUPABASE_URL, requireServerEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
