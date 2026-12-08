"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { PasswordInput } from "@/features/auth/components/password-input";
import { changePasswordAction, updateProfileAction } from "../actions";

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const [state, action] = useActionState(updateProfileAction, {});
  const fe = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.success) toast.success(state.success);
  }, [state]);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} />
      <FormField id="full_name" label="Votre nom" errors={fe.full_name}>
        <Input {...fieldA11y("full_name", fe.full_name)} defaultValue={fullName} autoComplete="name" maxLength={120} />
      </FormField>
      <FormField id="email" label="Adresse e-mail" hint="Le changement d'adresse sera proposé ultérieurement.">
        <Input id="email" value={email} readOnly disabled />
      </FormField>
      <div className="flex justify-end">
        <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
      </div>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, {});
  const form = useRef<HTMLFormElement>(null);
  const fe = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.success) {
      toast.success(state.success);
      form.current?.reset();
    }
  }, [state]);
  return (
    <form ref={form} action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} />
      <FormField id="currentPassword" label="Mot de passe actuel" errors={fe.currentPassword}>
        <PasswordInput {...fieldA11y("currentPassword", fe.currentPassword)} autoComplete="current-password" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="password" label="Nouveau mot de passe" hint="8 caractères minimum, lettres et chiffres." errors={fe.password}>
          <PasswordInput {...fieldA11y("password", fe.password, true)} autoComplete="new-password" />
        </FormField>
        <FormField id="confirmPassword" label="Confirmation" errors={fe.confirmPassword}>
          <PasswordInput {...fieldA11y("confirmPassword", fe.confirmPassword)} autoComplete="new-password" />
        </FormField>
      </div>
      <div className="flex justify-end">
        <SubmitButton pendingLabel="Modification…">Modifier le mot de passe</SubmitButton>
      </div>
    </form>
  );
}
