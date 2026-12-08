import "server-only";
import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import type { Json } from "@/lib/supabase/database.types";
import type { StaffUser } from "./auth";

/** Trace une action d'administration (adresse IP hachée, jamais en clair). */
export async function auditAdmin(
  actor: StaffUser,
  action: string,
  target: { organizationId?: string | null; type?: string; id?: string | null },
  metadata: Record<string, unknown> = {},
) {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  const { error } = await createAdminClient()
    .from("audit_logs")
    .insert({
      actor_id: actor.id,
      actor_role: actor.platformRole,
      organization_id: target.organizationId ?? null,
      action,
      target_type: target.type ?? null,
      target_id: target.id ?? null,
      metadata: metadata as NonNullable<Json>,
      ip_hash: ip
        ? createHash("sha256").update(ip).digest("hex").slice(0, 32)
        : null,
      user_agent: (h.get("user-agent") ?? "").slice(0, 300) || null,
    });
  if (error) logger.error({ err: error, action }, "admin.audit_failed");
}
