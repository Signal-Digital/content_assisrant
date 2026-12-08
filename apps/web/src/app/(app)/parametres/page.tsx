import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { SubmitButton } from "@/components/forms/submit-button";
import { requireUser } from "@/lib/auth";
import { signOutAction } from "@/features/auth/actions";
import { ChangePasswordForm, ProfileForm } from "@/features/account/components/account-forms";

export const metadata: Metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="space-y-6">
      <PageHeader title="Paramètres" description="Votre compte, votre sécurité et vos données." />
      <Card>
        <CardHeader>
          <CardTitle>Mon compte</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm fullName={user.fullName ?? ""} email={user.email} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Sécurité</CardTitle>
          <CardDescription>Changez votre mot de passe. Un e-mail de confirmation vous sera envoyé.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Mes données</CardTitle>
          <CardDescription>
            L&apos;export de vos données et la suppression de votre compte seront disponibles avant l&apos;ouverture du
            service (phase 10). En attendant, contactez-nous pour toute demande.
          </CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Session</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={signOutAction}>
            <SubmitButton variant="outline" pendingLabel="Déconnexion…">
              Se déconnecter
            </SubmitButton>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
