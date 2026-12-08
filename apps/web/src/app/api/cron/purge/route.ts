import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env.server";
import { logger } from "@/lib/logger";
import { purgeTrash } from "@/features/account/gdpr";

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
    return NextResponse.json({ ok: true, ...(await purgeTrash()) });
  } catch (err) {
    logger.error({ err }, "cron.purge_failed");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
