import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { SubmitButton } from "@/components/forms/submit-button";
import type { Database } from "@/lib/supabase/database.types";
import { savePlanAction } from "../actions";

type Plan = Database["public"]["Tables"]["plans"]["Row"];

function Field({
  id,
  label,
  children,
  hint,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Formulaire de création / modification d'une offre (prix et crédits = données). */
export function PlanForm({
  plan,
  canWrite,
}: {
  plan?: Plan;
  canWrite: boolean;
}) {
  const f = (plan?.features ?? {}) as {
    highlights?: string[];
    recommended?: boolean;
  };
  const p = plan?.id ?? "new";
  return (
    <form
      action={savePlanAction}
      className="space-y-4"
      data-testid={`form-offre-${plan?.code ?? "nouvelle"}`}
    >
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id={`${p}-name`} label="Nom">
          <Input
            id={`${p}-name`}
            name="name"
            defaultValue={plan?.name}
            required
            maxLength={80}
          />
        </Field>
        <Field
          id={`${p}-code`}
          label="Code"
          hint="Identifiant technique, ne pas changer après la première vente."
        >
          <Input
            id={`${p}-code`}
            name="code"
            defaultValue={plan?.code}
            required
            pattern="[a-z0-9_\-]{2,40}"
          />
        </Field>
        <Field
          id={`${p}-price`}
          label="Prix mensuel (€, net)"
          hint="Vide = sans paiement en ligne (accompagnement)."
        >
          <Input
            id={`${p}-price`}
            name="price_eur"
            inputMode="decimal"
            defaultValue={
              plan?.price_cents != null
                ? String(plan.price_cents / 100).replace(".", ",")
                : ""
            }
          />
        </Field>
        <Field id={`${p}-credits`} label="Crédits par mois">
          <Input
            id={`${p}-credits`}
            name="monthly_credits"
            type="number"
            min={0}
            defaultValue={plan?.monthly_credits ?? 0}
            required
          />
        </Field>
        <Field id={`${p}-rollover`} label="Crédits non utilisés">
          <NativeSelect
            id={`${p}-rollover`}
            name="credit_rollover"
            defaultValue={plan?.credit_rollover ?? "capped"}
          >
            <option value="capped">Reportés, avec plafond</option>
            <option value="accumulate">Reportés sans limite</option>
            <option value="reset">Perdus à chaque recharge</option>
          </NativeSelect>
        </Field>
        <Field
          id={`${p}-cap`}
          label="Plafond du solde à la recharge"
          hint="Pour le report plafonné (ex. 2 × crédits du mois)."
        >
          <Input
            id={`${p}-cap`}
            name="rollover_cap"
            type="number"
            min={0}
            defaultValue={plan?.rollover_cap ?? ""}
          />
        </Field>
      </div>
      <Field id={`${p}-desc`} label="Description">
        <Input
          id={`${p}-desc`}
          name="description"
          defaultValue={plan?.description ?? ""}
          maxLength={1000}
        />
      </Field>
      <Field id={`${p}-hl`} label="Points forts (une ligne par point)">
        <Textarea
          id={`${p}-hl`}
          name="highlights"
          rows={3}
          defaultValue={(f.highlights ?? []).join("\n")}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        {(
          [
            ["is_public", "Affichée aux clients", plan?.is_public ?? false],
            ["is_active", "Active", plan?.is_active ?? true],
            [
              "recommended",
              "Mise en avant « Recommandé »",
              f.recommended ?? false,
            ],
          ] as const
        ).map(([name, label, checked]) => (
          <label key={name} className="flex items-center gap-2">
            <Checkbox name={name} defaultChecked={checked} />
            {label}
          </label>
        ))}
        <label className="flex items-center gap-2">
          Ordre
          <Input
            name="sort_order"
            type="number"
            min={0}
            className="h-8 w-20"
            defaultValue={plan?.sort_order ?? 50}
            aria-label="Ordre d'affichage"
          />
        </label>
      </div>
      <SubmitButton disabled={!canWrite}>
        {plan ? "Enregistrer l'offre" : "Créer l'offre"}
      </SubmitButton>
    </form>
  );
}
