import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { buildExport, emailHash } from "@/features/account/gdpr";

export const dynamic = "force-dynamic";

/** Droit d'accès et à la portabilité (RGPD, art. 15 et 20) : fichier JSON téléchargeable. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const data = await buildExport(user);
    await createAdminClient().from("data_requests").insert({
      type: "export",
      user_id: user.id,
      organization_id: user.organization?.id ?? null,
      email_hash: emailHash(user.email),
      completed_at: new Date().toISOString(),
    });
    logger.info({ userId: user.id }, "gdpr.export");
    const day = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="brio-mes-donnees-${day}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    logger.error({ err, userId: user.id }, "gdpr.export_failed");
    return NextResponse.json({ error: "export_failed" }, { status: 500 });
  }
}
