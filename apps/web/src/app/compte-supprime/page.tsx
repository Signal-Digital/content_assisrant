import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export const metadata: Metadata = { title: "Compte supprimé", robots: { index: false } };

export default function AccountDeletedPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <CheckCircle2 className="size-10 text-turquoise-strong" aria-hidden />
      <h1 className="text-2xl font-semibold">Votre compte a été supprimé</h1>
      <p className="max-w-md text-muted-foreground">
        Vos données et vos fichiers ont été effacés. Merci d&apos;avoir utilisé Brio.
      </p>
      <Link href="/" className="text-sm font-medium text-turquoise-strong underline-offset-4 hover:underline">
        Retour à l&apos;accueil
      </Link>
    </main>
  );
}
