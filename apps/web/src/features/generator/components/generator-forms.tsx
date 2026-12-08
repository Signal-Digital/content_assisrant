"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Coins } from "lucide-react";
import {
  contentFormatLabels,
  contentFormats,
  marketingGoalLabels,
  marketingGoals,
  socialPlatformLabels,
  socialPlatforms,
} from "@content-assistant/shared";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { NativeSelect } from "@/components/forms/native-select";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { generateIdeasAction, generatePostAction, type GeneratorState } from "../actions";

type CostProps = { cost: number | null; balance: number; profileReady: boolean };

/** Coût, solde et éventuel blocage, affichés au-dessus du bouton. */
function CostLine({ cost, balance, profileReady }: CostProps) {
  if (!profileReady) {
    return (
      <p className="text-sm text-muted-foreground">
        Complétez d&apos;abord{" "}
        <Link href="/entreprise" className="font-medium text-turquoise-strong underline">
          le profil de votre entreprise
        </Link>{" "}
        : l&apos;IA s&apos;en sert pour écrire à votre image.
      </p>
    );
  }
  if (cost === null) return <p className="text-sm text-muted-foreground">Ce service est momentanément désactivé.</p>;
  const enough = balance >= cost;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-sm" data-testid="cout-generation">
      <Coins className="size-4 text-turquoise-strong" aria-hidden />
      <span>
        Coût : <strong>{cost} crédit{cost > 1 ? "s" : ""}</strong> · Solde :{" "}
        <strong>{balance.toLocaleString("fr-FR")}</strong>
      </span>
      {!enough && <span className="text-destructive">— crédits insuffisants</span>}
    </p>
  );
}

const PENDING = "Rédaction en cours… (jusqu'à une minute)";

export function IdeasForm({ initialKey, ...cost }: CostProps & { initialKey: string }) {
  const [state, action] = useActionState<GeneratorState, FormData>(generateIdeasAction, {});
  const key = state.nextKey ?? initialKey;
  const fe = state.fieldErrors ?? {};
  const disabled = !cost.profileReady || cost.cost === null || cost.balance < cost.cost;

  return (
    <form action={action} className="space-y-4" data-testid="form-idees">
      <input type="hidden" name="idempotency_key" value={key} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="platform" label="Réseau" errors={fe.platform}>
          <NativeSelect {...fieldA11y("platform", fe.platform)} defaultValue="">
            <option value="">Tous mes réseaux</option>
            {socialPlatforms.map((p) => (
              <option key={p} value={p}>
                {socialPlatformLabels[p]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="objective" label="Objectif" errors={fe.objective}>
          <NativeSelect {...fieldA11y("objective", fe.objective)} defaultValue="">
            <option value="">Selon mon profil</option>
            {marketingGoals.map((g) => (
              <option key={g} value={g}>
                {marketingGoalLabels[g]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <FormField
        id="theme"
        label="Thème ou actualité (facultatif)"
        hint="Ex. : nouvelle carte d'hiver, portes ouvertes samedi, fête des pères…"
        errors={fe.theme}
      >
        <Input {...fieldA11y("theme", fe.theme, true)} maxLength={300} autoComplete="off" />
      </FormField>
      <CostLine {...cost} />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingLabel={PENDING} className="w-full sm:w-auto" disabled={disabled}>
        Proposer 5 idées
      </SubmitButton>
    </form>
  );
}

export type IdeaPrefill = {
  id: string;
  title: string;
  description: string | null;
  platform: string | null;
  format: string | null;
  objective: string | null;
  hook: string | null;
};

export function PostForm({
  initialKey,
  idea,
  defaultPlatform,
  ...cost
}: CostProps & { initialKey: string; idea: IdeaPrefill | null; defaultPlatform: string }) {
  const [state, action] = useActionState<GeneratorState, FormData>(generatePostAction, {});
  const key = state.nextKey ?? initialKey;
  const fe = state.fieldErrors ?? {};
  const disabled = !cost.profileReady || cost.cost === null || cost.balance < cost.cost;
  const subject = idea ? [idea.title, idea.description, idea.hook ? `Accroche envisagée : ${idea.hook}` : null].filter(Boolean).join("\n") : "";

  return (
    <form action={action} className="space-y-4" data-testid="form-redaction">
      <input type="hidden" name="idempotency_key" value={key} />
      {idea && <input type="hidden" name="idea_id" value={idea.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="platform" label="Réseau" errors={fe.platform}>
          <NativeSelect {...fieldA11y("platform", fe.platform)} defaultValue={idea?.platform ?? defaultPlatform} required>
            {socialPlatforms.map((p) => (
              <option key={p} value={p}>
                {socialPlatformLabels[p]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="format" label="Format" errors={fe.format}>
          <NativeSelect {...fieldA11y("format", fe.format)} defaultValue={idea?.format ?? ""}>
            <option value="">Au choix</option>
            {contentFormats.map((f) => (
              <option key={f} value={f}>
                {contentFormatLabels[f]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="length" label="Longueur" errors={fe.length}>
          <NativeSelect {...fieldA11y("length", fe.length)} defaultValue="moyen">
            <option value="court">Courte</option>
            <option value="moyen">Moyenne</option>
            <option value="long">Développée</option>
          </NativeSelect>
        </FormField>
      </div>
      <FormField id="objective" label="Objectif" errors={fe.objective}>
        <NativeSelect {...fieldA11y("objective", fe.objective)} defaultValue={idea?.objective ?? ""}>
          <option value="">Selon mon profil</option>
          {marketingGoals.map((g) => (
            <option key={g} value={g}>
              {marketingGoalLabels[g]}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        id="subject"
        label="Sujet de la publication"
        hint="Ce que vous voulez annoncer ou raconter. Donnez les vrais détails (dates, prix, noms) : l'IA n'en invente pas."
        errors={fe.subject}
      >
        <Textarea {...fieldA11y("subject", fe.subject, true)} defaultValue={subject} rows={5} maxLength={1500} required minLength={10} />
      </FormField>
      <CostLine {...cost} />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingLabel={PENDING} className="w-full sm:w-auto" disabled={disabled}>
        Rédiger la publication
      </SubmitButton>
    </form>
  );
}
