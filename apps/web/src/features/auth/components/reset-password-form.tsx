"use client";

import { useActionState } from "react";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { resetPasswordAction } from "../actions";
import { PasswordInput } from "./password-input";

export function ResetPasswordForm() {
  const [state, action] = useActionState(resetPasswordAction, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} />
      <FormField id="password" label="Nouveau mot de passe" hint="Au moins 8 caractères, avec des lettres et des chiffres." errors={fe.password}>
        <PasswordInput {...fieldA11y("password", fe.password, true)} autoComplete="new-password" required />
      </FormField>
      <FormField id="confirmPassword" label="Confirmez le mot de passe" errors={fe.confirmPassword}>
        <PasswordInput {...fieldA11y("confirmPassword", fe.confirmPassword)} autoComplete="new-password" required />
      </FormField>
      <SubmitButton className="w-full" pendingLabel="Enregistrement…">
        Enregistrer le mot de passe
      </SubmitButton>
    </form>
  );
}
