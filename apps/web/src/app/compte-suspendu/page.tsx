import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { signOutAction } from "@/features/auth/actions";
import { SubmitButton } from "@/components/forms/submit-button";

export const metadata: Metadata = { title: "Accès suspendu", robots: { index: false, follow: false } };

export default function SuspendedPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <ShieldAlert className="size-10 text-destructive" aria-hidden />
      <h1 className="text-2xl font-semibold">Accès suspendu</h1>
      <p className="max-w-md text-muted-foreground">
        L&apos;accès à ce compte est momentanément suspendu. Contactez le support pour en savoir plus.
      </p>
      <form action={signOutAction}>
        <SubmitButton variant="outline">Se déconnecter</SubmitButton>
      </form>
    </main>
  );
}
