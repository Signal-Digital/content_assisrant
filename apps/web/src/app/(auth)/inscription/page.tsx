import type { Metadata } from "next";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Créer un compte" };

export default function SignUpPage() {
  return (
    <>
      <AuthHeading title="Créer votre compte" description="Quelques secondes suffisent. Aucune carte bancaire demandée." />
      <SignUpForm />
    </>
  );
}
