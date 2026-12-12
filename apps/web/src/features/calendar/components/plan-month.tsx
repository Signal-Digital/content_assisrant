"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Coins, Sparkles } from "lucide-react";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { planMonthAction, type PlanState } from "../actions";

type Props = {
  initialKey: string;
  month: string;
  monthName: string;
  count: number;
  goal: number | null;
  cost: number | null;
  balance: number;
  profileReady: boolean;
};

/** « Brio, planifie mon mois » : idées datées, placées dans le calendrier. */
export function PlanMonthForm({ initialKey, month, monthName, count, goal, cost, balance, profileReady }: Props) {
  const [state, action] = useActionState<PlanState, FormData>(planMonthAction, {});
  const key = state.nextKey ?? initialKey;
  const disabled = !profileReady || cost === null || balance < cost;

  return (
    <form action={action} className="space-y-4" data-testid="form-plan">
      <input type="hidden" name="idempotency_key" value={key} />
      <input type="hidden" name="month" value={month} />
      <p className="text-sm">
        Brio prévoit <strong>{count} publications</strong> pour {monthName}
        {goal ? `, selon votre objectif de ${goal} par semaine` : " (environ 3 par semaine : fixez votre objectif ci-dessus pour ajuster)"}. Il
        tient compte de votre métier, de vos réseaux et des temps forts du calendrier (fêtes, saisons…).
      </p>
      <FormField
        id="notes"
        label="Vos temps forts du mois (facultatif)"
        hint="Ex. : portes ouvertes le samedi 19, nouvelle carte le 15, fermeture du 24 au 26. Brio n'invente aucune date."
      >
        <Textarea {...fieldA11y("notes", undefined, true)} rows={3} maxLength={800} />
      </FormField>
      {!profileReady ? (
        <p className="text-sm text-muted-foreground">
          Complétez d&apos;abord{" "}
          <Link href="/entreprise" className="font-medium text-turquoise-strong underline">
            le profil de votre entreprise
          </Link>
          .
        </p>
      ) : cost === null ? (
        <p className="text-sm text-muted-foreground">Ce service est momentanément désactivé.</p>
      ) : (
        <p className="flex flex-wrap items-center gap-1.5 text-sm" data-testid="cout-plan">
          <Coins className="size-4 text-turquoise-strong" aria-hidden />
          Coût : <strong>{cost} crédits</strong> · Solde : <strong>{balance.toLocaleString("fr-FR")}</strong>
          {balance < cost && <span className="text-destructive">— crédits insuffisants</span>}
        </p>
      )}
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingLabel="Brio prépare votre mois… (jusqu'à une minute)" disabled={disabled}>
        <Sparkles aria-hidden /> Planifier {monthName}
      </SubmitButton>
    </form>
  );
}
