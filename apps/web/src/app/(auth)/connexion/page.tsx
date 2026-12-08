import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { safeNextPath } from "@/lib/safe-redirect";
import { AuthHeading } from "../auth-heading";

export const metadata: Metadata = { title: "Connexion" };

const notices: Record<string, string> = {
  lien: "Ce lien n'est plus valide ou a déjà été utilisé. Connectez-vous ou refaites une demande.",
  confirme: "Votre adresse e-mail est confirmée. Vous pouvez vous connecter.",
};

export default async function SignInPage({ searchParams }: PageProps<"/connexion">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNextPath(sp.next) : undefined;
  const notice = typeof sp.message === "string" ? notices[sp.message] : undefined;
  return (
    <>
      <AuthHeading
        title="Connexion"
        description={
          <>
            Pas encore de compte ?{" "}
            <Link href="/inscription" className="font-medium text-turquoise-strong hover:underline">
              Créer un compte
            </Link>
          </>
        }
      />
      <SignInForm next={next} notice={notice} />
    </>
  );
}
