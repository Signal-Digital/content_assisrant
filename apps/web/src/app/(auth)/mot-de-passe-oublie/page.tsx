import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading
        title="Mot de passe oublié"
        description="Indiquez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe."
      />
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm">
        <Link href="/connexion" className="text-turquoise-strong hover:underline">
          Retour à la connexion
        </Link>
      </p>
    </>
  );
}
