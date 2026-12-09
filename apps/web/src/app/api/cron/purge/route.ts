import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env.server";
import { logger } from "@/lib/logger";
import { purgeTrash } from "@/features/account/gdpr";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Tâche nocturne : vide la corbeille (fichiers supprimés depuis plus de 30 jours). */
export async function GET(request: Request) {
  const secret = serverEnv().CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const ok =
    !!secret &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await purgeTrash();
    await recordRun(true, result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    logger.error({ err }, "cron.purge_failed");
    await recordRun(false, { error: err instanceof Error ? err.message.slice(0, 200) : "inconnue" });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

/** Trace consultable dans l'administration ; conserve 90 jours d'historique. */
async function recordRun(ok: boolean, details: Record<string, unknown>) {
  try {
    const db = createAdminClient();
    await db.from("cron_runs").insert({ job: "purge", ok, details: details as never });
    await db.from("cron_runs").delete().lt("ran_at", new Date(Date.now() - 90 * 86_400_000).toISOString());
  } catch (err) {
    logger.error({ err }, "cron.record_failed");
  }
}
