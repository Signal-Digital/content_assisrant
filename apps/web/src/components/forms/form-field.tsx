import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

/** Champ de formulaire accessible : libellé, aide et message d'erreur reliés au champ. */
export function FormField({
  id,
  label,
  hint,
  errors,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  errors?: string[];
  children: ReactNode;
}) {
  const error = errors?.[0];
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function fieldA11y(id: string, errors?: string[], hint?: boolean) {
  const describedBy = errors?.length ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return { id, name: id, "aria-invalid": errors?.length ? true : undefined, "aria-describedby": describedBy };
}
