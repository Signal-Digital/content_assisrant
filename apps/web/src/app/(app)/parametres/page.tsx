import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { SubmitButton } from "@/components/forms/submit-button";
import { requireUser } from "@/lib/auth";
import { signOutAction } from "@/features/auth/actions";
import { ChangePasswordForm, DeleteAccountForm, ProfileForm } from "@/features/account/components/account-forms";
import { deletionBlocker } from "@/features/account/gdpr";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

export const metadata: Metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const user = await requireUser();
  const blocked = await deletionBlocker(user);
  const manages = user.organization?.role === "owner" || user.organization?.role === "admin";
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
            Téléchargez une copie de toutes vos données : compte{manages ? ", entreprise, contenus et liens vers vos fichiers (valables 7 jours)" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <a href="/api/compte/export" download data-testid="export-donnees">
              <Download aria-hidden /> Télécharger mes données
            </a>
          </Button>
        </CardContent>
      </Card>
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle>Supprimer mon compte</CardTitle>
        </CardHeader>
        <CardContent>
          {blocked ? (
            <p className="text-sm text-muted-foreground" data-testid="suppression-impossible">
              {blocked.reason}
            </p>
          ) : (
            <DeleteAccountForm ownsCompany={user.organization?.role === "owner"} />
          )}
        </CardContent>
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
