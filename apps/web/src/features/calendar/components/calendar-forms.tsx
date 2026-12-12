"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { CalendarCheck, CalendarX, CheckCircle2, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/forms/native-select";
import { markPublishedAction, schedulePostAction, setWeeklyGoalAction, type CalendarState } from "../actions";

type Action = (prev: CalendarState, formData: FormData) => Promise<CalendarState>;

/**
 * Action avec notification. La notification part dès la réponse du serveur, avant le
 * rafraîchissement de la page (qui peut retirer le formulaire, ex. liste « À planifier »).
 */
function useCalendarAction(action: Action) {
  return useActionState<CalendarState, FormData>(async (prev, formData) => {
    const state = await action(prev, formData);
    if (state.error) toast.error(state.error);
    else if (state.success) toast.success(state.success);
    return state;
  }, {});
}

function Submit({ children, variant = "outline", label }: { children: React.ReactNode; variant?: "outline" | "default" | "ghost"; label?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant={variant} disabled={pending} aria-label={label}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

/** Choix de la date prévue d'une publication. */
export function ScheduleForm({ postId, date, compact = false }: { postId: string; date: string | null; compact?: boolean }) {
  const [, action] = useCalendarAction(schedulePostAction);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={action} className="flex flex-wrap items-center gap-2" data-testid="form-planifier">
        <input type="hidden" name="id" value={postId} />
        <Input
          type="date"
          name="date"
          defaultValue={date ?? ""}
          required
          aria-label="Date de publication prévue"
          className={compact ? "h-8 w-40" : "w-44"}
        />
        <Submit>
          <CalendarCheck aria-hidden /> {date ? "Changer la date" : "Planifier"}
        </Submit>
      </form>
      {date && !compact && (
        <form action={action}>
          <input type="hidden" name="id" value={postId} />
          <input type="hidden" name="date" value="" />
          <Submit variant="ghost">
            <CalendarX aria-hidden /> Retirer du calendrier
          </Submit>
        </form>
      )}
    </div>
  );
}

/** « Je l'ai publiée » : Brio ne publie pas lui-même, la personne coche une fois postée. */
export function PublishedToggle({ postId, publishedAt }: { postId: string; publishedAt: string | null }) {
  const [, action] = useCalendarAction(markPublishedAction);
  return (
    <form action={action} data-testid="form-publiee">
      <input type="hidden" name="id" value={postId} />
      <input type="hidden" name="published" value={publishedAt ? "0" : "1"} />
      {publishedAt ? (
        <Submit variant="ghost">
          <Undo2 aria-hidden /> Annuler « publiée »
        </Submit>
      ) : (
        <Submit variant="default">
          <CheckCircle2 aria-hidden /> Je l&apos;ai publiée
        </Submit>
      )}
    </form>
  );
}

/** Objectif de publications par semaine. */
export function GoalForm({ goal }: { goal: number | null }) {
  const [, action] = useCalendarAction(setWeeklyGoalAction);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" data-testid="form-objectif">
      <label htmlFor="goal" className="text-sm">
        Mon objectif :
      </label>
      <NativeSelect key={goal ?? 0} id="goal" name="goal" defaultValue={goal ? String(goal) : ""} className="h-8 w-auto">
        <option value="">Aucun</option>
        {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {n} par semaine
          </option>
        ))}
      </NativeSelect>
      <Submit>Enregistrer</Submit>
    </form>
  );
}
