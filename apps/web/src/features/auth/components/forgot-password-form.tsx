"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Turnstile } from "@/components/forms/turnstile";
import { forgotPasswordAction } from "../actions";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} success={state.success} />
      {!state.success && (
        <>
          <FormField id="email" label="Adresse e-mail" errors={fe.email}>
            <Input {...fieldA11y("email", fe.email)} type="email" autoComplete="email" required defaultValue={state.values?.email} />
          </FormField>
          <Turnstile resetSignal={state} />
          <SubmitButton className="w-full" pendingLabel="Envoi…">
            Recevoir le lien
          </SubmitButton>
        </>
      )}
    </form>
  );
}
