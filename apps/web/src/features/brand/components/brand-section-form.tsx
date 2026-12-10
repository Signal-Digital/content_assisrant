"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import {
  brandToneLabels,
  brandTones,
  marketingGoalLabels,
  marketingGoals,
  sectorSuggestions,
  socialPlatformLabels,
  socialPlatforms,
} from "@content-assistant/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { cn } from "@/lib/utils";
import type { BrandProfile } from "../queries";
import { DEFAULT_COLORS, type BrandSection } from "../schemas";
import { saveBrandSectionAction } from "../actions";
import { LogoUploader } from "./logo-uploader";

type Props = {
  section: BrandSection;
  profile: BrandProfile;
  mode: "wizard" | "edit";
  readOnly?: boolean;
  logoUrl?: string | null;
  submitLabel?: string;
  secondaryAction?: React.ReactNode;
};

function ChoiceCard({
  type,
  name,
  value,
  defaultChecked,
  disabled,
  children,
}: {
  type: "checkbox" | "radio";
  name: string;
  value: string;
  defaultChecked?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 text-sm transition-colors",
        "hover:border-turquoise has-[:checked]:border-turquoise has-[:checked]:bg-turquoise-soft",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
        disabled && "cursor-not-allowed opacity-70",
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        disabled={disabled}
        className="mt-0.5 size-4 accent-[var(--turquoise-600)]"
      />
      <span className="space-y-0.5">{children}</span>
    </label>
  );
}

export function BrandSectionForm({ section, profile, mode, readOnly, logoUrl, submitLabel, secondaryAction }: Props) {
  const [state, action] = useActionState(saveBrandSectionAction, {});
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.success) toast.success(state.success);
  }, [state]);

  const colors = { ...DEFAULT_COLORS, ...(profile.colors as Record<string, string>) };

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="mode" value={mode} />
      <FormMessage error={state.error} />

      <fieldset disabled={readOnly} className="space-y-5">
        {section === "entreprise" && (
          <>
            <FormField id="business_name" label="Nom de l'entreprise" errors={fe.business_name}>
              <Input {...fieldA11y("business_name", fe.business_name)} defaultValue={profile.business_name ?? ""} maxLength={120} required />
            </FormField>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id="sector" label="Secteur d'activité" hint="Choisissez une suggestion ou écrivez librement." errors={fe.sector}>
                <Input {...fieldA11y("sector", fe.sector, true)} list="sector-list" defaultValue={profile.sector ?? ""} maxLength={120} />
              </FormField>
              <datalist id="sector-list">
                {sectorSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              <FormField id="location" label="Ville ou zone d'activité" errors={fe.location}>
                <Input {...fieldA11y("location", fe.location)} defaultValue={profile.location ?? ""} maxLength={120} placeholder="Ex. : Lyon et alentours" />
              </FormField>
            </div>
            <FormField id="description" label="Présentez votre entreprise en quelques phrases" hint="Votre histoire, ce qui vous rend unique, vos valeurs…" errors={fe.description}>
              <Textarea {...fieldA11y("description", fe.description, true)} defaultValue={profile.description ?? ""} rows={4} maxLength={2000} />
            </FormField>
          </>
        )}

        {section === "clientele" && (
          <>
            <FormField id="products_services" label="Vos produits et services" hint="Listez vos principales offres, une par ligne si vous le souhaitez." errors={fe.products_services}>
              <Textarea {...fieldA11y("products_services", fe.products_services, true)} defaultValue={profile.products_services ?? ""} rows={4} maxLength={3000} />
            </FormField>
            <FormField id="target_audience" label="Votre clientèle" hint="Qui sont vos clients ? Âge, situation, attentes…" errors={fe.target_audience}>
              <Textarea {...fieldA11y("target_audience", fe.target_audience, true)} defaultValue={profile.target_audience ?? ""} rows={3} maxLength={2000} />
            </FormField>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Vos objectifs sur les réseaux sociaux</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {marketingGoals.map((g) => (
                  <ChoiceCard key={g} type="checkbox" name="marketing_goals" value={g} defaultChecked={profile.marketing_goals.includes(g)}>
                    {marketingGoalLabels[g]}
                  </ChoiceCard>
                ))}
              </div>
            </fieldset>
          </>
        )}

        {section === "style" && (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Le ton de vos publications</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {brandTones.map((t) => (
                  <ChoiceCard key={t} type="radio" name="tone" value={t} defaultChecked={profile.tone === t}>
                    <span className="block font-medium">{brandToneLabels[t].label}</span>
                    <span className="block text-xs text-muted-foreground">{brandToneLabels[t].example}</span>
                  </ChoiceCard>
                ))}
              </div>
            </fieldset>
            <FormField id="tone_notes" label="Précisions (facultatif)" hint="Ex. : tutoyer les clients, éviter les emojis, mots à privilégier…" errors={fe.tone_notes}>
              <Textarea {...fieldA11y("tone_notes", fe.tone_notes, true)} defaultValue={profile.tone_notes ?? ""} rows={3} maxLength={1000} />
            </FormField>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Les réseaux sociaux que vous utilisez</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {socialPlatforms.map((p) => (
                  <ChoiceCard key={p} type="checkbox" name="social_networks" value={p} defaultChecked={profile.social_networks.includes(p)}>
                    {socialPlatformLabels[p]}
                  </ChoiceCard>
                ))}
              </div>
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Vos vidéos</legend>
              <ChoiceCard type="checkbox" name="no_face_camera" value="on" defaultChecked={profile.no_face_camera}>
                <span className="block font-medium">Je ne souhaite pas apparaître face caméra</span>
                <span className="block text-xs text-muted-foreground">
                  Les idées proposeront des vidéos sans vous montrer : écran filmé, produits, mains, voix off, texte à l&apos;écran.
                </span>
              </ChoiceCard>
            </fieldset>
          </>
        )}

        {section === "identite" && (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium">Votre logo</p>
              <LogoUploader organizationId={profile.organization_id} logoUrl={logoUrl ?? null} readOnly={readOnly} />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Vos couleurs</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    ["primary", "Couleur principale"],
                    ["secondary", "Couleur secondaire"],
                    ["accent", "Couleur d'accent"],
                  ] as const
                ).map(([key, label]) => {
                  const id = `color_${key}`;
                  return (
                    <FormField key={key} id={id} label={label} errors={fe[id]}>
                      <div className="flex items-center gap-2">
                        <input
                          {...fieldA11y(id, fe[id])}
                          type="color"
                          defaultValue={colors[key]}
                          className="h-10 w-16 cursor-pointer rounded-md border bg-card p-1"
                        />
                      </div>
                    </FormField>
                  );
                })}
              </div>
            </fieldset>
          </>
        )}
      </fieldset>

      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div>{secondaryAction}</div>
          <SubmitButton pendingLabel="Enregistrement…">{submitLabel ?? "Enregistrer"}</SubmitButton>
        </div>
      )}
    </form>
  );
}
