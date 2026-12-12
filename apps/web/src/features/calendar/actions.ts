"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { isDayKey, scheduledValue } from "./dates";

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
