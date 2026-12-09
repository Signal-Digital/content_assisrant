import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Vérifiez votre e-mail", robots: { index: false, follow: false } };

export default function VerifyEmailPage() {
  return (
    <div className="space-y-4">
      <span className="flex size-12 items-center justify-center rounded-xl bg-turquoise-soft text-turquoise-strong">
        <MailCheck className="size-6" aria-hidden />
      </span>
      <AuthHeading
        title="Vérifiez votre boîte e-mail"
        description="Nous vous avons envoyé un lien de confirmation. Cliquez dessus pour activer votre compte et commencer."
      />
      <p className="text-sm text-muted-foreground">
        Rien reçu après quelques minutes ? Pensez à regarder dans vos courriers indésirables.
      </p>
      <Link href="/connexion" className="text-sm font-medium text-turquoise-strong hover:underline">
        Retour à la connexion
      </Link>
    </div>
  );
}
