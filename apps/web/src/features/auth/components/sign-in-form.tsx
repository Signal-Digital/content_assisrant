"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Turnstile } from "@/components/forms/turnstile";
import { signInAction } from "../actions";
import { PasswordInput } from "./password-input";

export function SignInForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState(signInAction, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} success={!state.error ? notice : undefined} />
      {next && <input type="hidden" name="next" value={next} />}
      <FormField id="email" label="Adresse e-mail" errors={fe.email}>
        <Input {...fieldA11y("email", fe.email)} type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </FormField>
      <FormField id="password" label="Mot de passe" errors={fe.password}>
        <PasswordInput {...fieldA11y("password", fe.password)} autoComplete="current-password" required />
      </FormField>
      <div className="flex justify-end">
        <Link href="/mot-de-passe-oublie" className="text-sm text-turquoise-strong hover:underline">
          Mot de passe oublié ?
        </Link>
      </div>
      <Turnstile resetSignal={state} />
      <SubmitButton className="w-full" pendingLabel="Connexion…">
        Se connecter
      </SubmitButton>
    </form>
  );
}
