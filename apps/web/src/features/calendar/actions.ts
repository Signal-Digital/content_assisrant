"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import type { PlanRequest } from "@content-assistant/ai";
import { runGeneration } from "@/features/generator/orchestrate";
import { dayKeyOf, dayLabel, isDayKey, monthLabel, monthParam, parseMonth, planCount, plannableDays, scheduledValue } from "./dates";
import { occasionsBetween } from "./occasions";

export type CalendarState = { ok?: boolean; error?: string; success?: string };

const refresh = (postId?: string) => {
  revalidatePath("/calendrier");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/bibliotheque");
  if (postId) revalidatePath(`/redaction/${postId}`);
};

const scheduleSchema = z.object({
  id: z.uuid(),
  date: z.string().refine((v) => v === "" || isDayKey(v), "Date invalide."),
});

/** Planifie une publication à une date (chaîne vide = retirer du calendrier). */
export async function schedulePostAction(_prev: CalendarState, formData: FormData): Promise<CalendarState> {
  const user = await requireUser();
  const parsed = scheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choisissez une date valide." };
  const { id, date } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .update({ scheduled_for: date ? scheduledValue(date) : null })
    .eq("id", id)
    .eq("organization_id", user.organization.id)
    .is("deleted_at", null)
    .select("id");
  if (error || !data?.length) {
    logger.error({ err: error, postId: id }, "calendar.schedule_failed");
    return { error: "La planification a échoué. Veuillez réessayer." };
  }
  refresh(id);
  return { ok: true, success: date ? "Publication planifiée." : "Publication retirée du calendrier." };
}

const publishedSchema = z.object({ id: z.uuid(), published: z.enum(["1", "0"]) });

/** Marque une publication comme publiée sur le réseau (ou annule). Brio ne publie pas lui-même. */
export async function markPublishedAction(_prev: CalendarState, formData: FormData): Promise<CalendarState> {
  const user = await requireUser();
  const parsed = publishedSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Demande invalide." };
  const { id, published } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    .update({ published_at: published === "1" ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("organization_id", user.organization.id)
    .is("deleted_at", null)
    .select("id");
  if (error || !data?.length) {
    logger.error({ err: error, postId: id }, "calendar.publish_failed");
    return { error: "L'enregistrement a échoué. Veuillez réessayer." };
  }
  refresh(id);
  return { ok: true, success: published === "1" ? "Bravo, publication marquée comme publiée !" : "Marque « publiée » retirée." };
}

const goalSchema = z.object({
  goal: z.string().refine((v) => v === "" || (/^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 14), "Objectif invalide."),
});

/** Objectif de publications par semaine (responsables de l'entreprise uniquement). */
export async function setWeeklyGoalAction(_prev: CalendarState, formData: FormData): Promise<CalendarState> {
  const user = await requireUser();
  if (!canEditOrganization(user)) return { error: "Seuls les responsables de l'entreprise peuvent modifier l'objectif." };
  const parsed = goalSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choisissez un objectif entre 1 et 14 publications par semaine." };
  const goal = parsed.data.goal ? Number(parsed.data.goal) : null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brand_profiles")
    .update({ posts_per_week: goal })
    .eq("organization_id", user.organization.id)
    .select("organization_id");
  if (error || !data?.length) {
    logger.error({ err: error }, "calendar.goal_failed");
    return { error: "L'enregistrement a échoué. Veuillez réessayer." };
  }
  refresh();
  return { ok: true, success: goal ? `Objectif enregistré : ${goal} publication${goal > 1 ? "s" : ""} par semaine.` : "Objectif retiré." };
}

const planSchema = z.object({
  idempotency_key: z.uuid({ message: "Formulaire expiré, rechargez la page." }),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  notes: z
    .string()
    .trim()
    .max(800, "800 caractères maximum.")
    .optional()
    .transform((v) => (v ? v : null)),
});

export type PlanState = { error?: string; success?: string; nextKey?: string };

/**
 * « Brio, planifie mon mois » : l'IA propose des idées datées (opération « plan.generate »,
 * coût lu en base), enregistrées comme idées et placées dans le calendrier.
 */
export async function planMonthAction(_prev: PlanState, formData: FormData): Promise<PlanState> {
  const done = (s: Omit<PlanState, "nextKey">): PlanState => ({ ...s, nextKey: crypto.randomUUID() });
  const user = await requireUser();
  const parsed = planSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return done({ error: parsed.error.issues[0]?.message ?? "Demande invalide." });
  const { idempotency_key, notes } = parsed.data;

  const today = dayKeyOf(new Date());
  const month = parseMonth(parsed.data.month, today);
  const days = plannableDays(month, today);
  if (days.length === 0) return done({ error: "Ce mois est terminé : choisissez un mois à venir." });

  const supabase = await createClient();
  const { data: brand } = await supabase
    .from("brand_profiles")
    .select("posts_per_week")
    .eq("organization_id", user.organization.id)
    .maybeSingle();
  const count = planCount(days.length, brand?.posts_per_week ?? null);

  const req: PlanRequest = {
    monthLabel: monthLabel(month).toLowerCase(),
    days: days.map((d) => ({ key: d, label: dayLabel(d).toLowerCase() })),
    count,
    occasions: occasionsBetween(days[0]!, days.at(-1)!).map((o) => ({ key: o.key, label: `${o.label}, ${dayLabel(o.key).toLowerCase()}` })),
    notes,
  };

  const outcome = await runGeneration({
    user,
    operationKey: "plan.generate",
    idempotencyKey: idempotency_key,
    request: { month: monthParam(month), count, notes },
    generate: ({ text, brand: b, settings }) => text().generatePlan(b!, req, settings),
    persist: async (admin, generationId, items) => {
      const { data, error } = await admin
        .from("content_ideas")
        .insert(
          items.map((i) => ({
            organization_id: user.organization.id,
            created_by: user.id,
            title: i.title,
            description: i.occasion ? `${i.description}\n\nTemps fort : ${i.occasion}.` : i.description,
            platform: i.platform,
            format: i.format,
            objective: i.objective,
            hook: i.hook,
            creation_tip: i.creation_tip,
            planned_for: i.date,
            generation_batch_id: generationId,
          })),
        )
        .select("id");
      if (error) throw error;
      return { idea_ids: (data ?? []).map((r) => r.id) };
    },
  });

  if (!outcome.ok) return done({ error: outcome.message });
  const n = ((outcome.result.idea_ids as string[] | undefined) ?? []).length;
  refresh();
  revalidatePath("/idees");
  return done({ success: `${n} publication${n > 1 ? "s" : ""} prévue${n > 1 ? "s" : ""} dans votre calendrier. Cliquez sur l'une d'elles pour la rédiger.` });
}
