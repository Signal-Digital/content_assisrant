"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Turnstile } from "@/components/forms/turnstile";
import { signUpAction } from "../actions";
import { PasswordInput } from "./password-input";

export function SignUpForm() {
  const [state, action] = useActionState(signUpAction, {});
  const fe = state.fieldErrors ?? {};
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} />
      <FormField id="fullName" label="Votre nom" errors={fe.fullName}>
        <Input {...fieldA11y("fullName", fe.fullName)} autoComplete="name" required defaultValue={v.fullName} />
      </FormField>
      <FormField id="companyName" label="Nom de votre entreprise" errors={fe.companyName}>
        <Input {...fieldA11y("companyName", fe.companyName)} autoComplete="organization" required defaultValue={v.companyName} />
      </FormField>
      <FormField id="email" label="Adresse e-mail" errors={fe.email}>
        <Input {...fieldA11y("email", fe.email)} type="email" autoComplete="email" required defaultValue={v.email} />
      </FormField>
      <FormField id="password" label="Mot de passe" hint="Au moins 8 caractères, avec des lettres et des chiffres." errors={fe.password}>
        <PasswordInput {...fieldA11y("password", fe.password, true)} autoComplete="new-password" required />
      </FormField>
      <div className="space-y-1.5">
        <div className="flex items-start gap-2">
          <Checkbox id="acceptTerms" name="acceptTerms" value="on" aria-invalid={fe.acceptTerms ? true : undefined} className="mt-0.5" />
          <Label htmlFor="acceptTerms" className="text-sm font-normal leading-snug">
            J&apos;accepte les{" "}
            <Link href="/conditions" target="_blank" className="underline underline-offset-4">
              conditions générales
            </Link>{" "}
            et la{" "}
            <Link href="/confidentialite" target="_blank" className="underline underline-offset-4">
              politique de confidentialité
            </Link>
            .
          </Label>
        </div>
        {fe.acceptTerms && (
          <p role="alert" className="text-sm text-destructive">
            {fe.acceptTerms[0]}
          </p>
        )}
      </div>
      <Turnstile resetSignal={state} />
      <SubmitButton className="w-full" pendingLabel="Création du compte…">
        Créer mon compte
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link href="/connexion" className="font-medium text-turquoise-strong hover:underline">
          Se connecter
        </Link>
      </p>
    </form>
  );
}
