import type { Metadata } from "next";
import Link from "next/link";
import { getAuthClaims } from "@/lib/auth";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Nouveau mot de passe", robots: { index: false, follow: false } };

export default async function ResetPasswordPage() {
  const claims = await getAuthClaims();
  if (!claims) {
    return (
      <>
        <AuthHeading title="Lien expiré" description="Ce lien de réinitialisation n'est plus valide." />
        <Link href="/mot-de-passe-oublie" className="text-sm font-medium text-turquoise-strong hover:underline">
          Refaire une demande
        </Link>
      </>
    );
  }
  return (
    <>
      <AuthHeading title="Choisissez un nouveau mot de passe" />
      <ResetPasswordForm />
    </>
  );
}
