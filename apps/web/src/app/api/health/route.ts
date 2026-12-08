import { NextResponse } from "next/server";
import { publicEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * Point de contrôle technique : vérifie que l'application joint Supabase.
 * Ne renvoie aucune donnée sensible.
 */
export async function GET() {
  const startedAt = Date.now();
  let supabase: "ok" | "error" = "error";

  try {
    const env = publicEnv();
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    supabase = res.ok ? "ok" : "error";
  } catch (error) {
    logger.warn({ err: error }, "health: Supabase injoignable");
    supabase = "error";
  }

  const healthy = supabase === "ok";
  return NextResponse.json(
    { status: healthy ? "ok" : "degraded", supabase, latencyMs: Date.now() - startedAt },
    { status: healthy ? 200 : 503 },
  );
}
