import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { getBrandProfile, getLogoUrl } from "@/features/brand/queries";
import { brandSections } from "@/features/brand/schemas";
import { BrandSectionForm } from "@/features/brand/components/brand-section-form";
import { signOutAction } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Bienvenue", robots: { index: false, follow: false } };

const steps = [
  { title: "Votre entreprise", description: "Présentez votre activité : l'IA s'en servira pour des contenus qui vous ressemblent." },
  { title: "Vos clients et objectifs", description: "À qui parlez-vous et que voulez-vous obtenir grâce aux réseaux sociaux ?" },
  { title: "Votre style", description: "Le ton de vos publications et les réseaux sur lesquels vous êtes présent." },
  { title: "Votre identité visuelle", description: "Votre logo et vos couleurs seront utilisés sur vos visuels et vidéos." },
];

export default async function WelcomePage({ searchParams }: PageProps<"/bienvenue">) {
  const user = await requireUser();
  if (!canEditOrganization(user)) redirect("/tableau-de-bord");

  const sp = await searchParams;
  const stepNumber = Math.min(Math.max(Number(sp.etape) || 1, 1), steps.length);
  const section = brandSections[stepNumber - 1]!;
  const step = steps[stepNumber - 1]!;

  const profile = await getBrandProfile(user.organization.id);
  if (!profile) redirect("/tableau-de-bord");
  const logoUrl = section === "identite" ? await getLogoUrl(profile.logo_path) : null;

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-navy text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <BrandLogo />
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm" className="text-white/80 hover:bg-white/10 hover:text-white">
              Se déconnecter
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div className="space-y-3">
          <p className="text-sm font-medium text-turquoise-strong">
            Étape {stepNumber} sur {steps.length}
          </p>
          <Progress value={(stepNumber / steps.length) * 100} aria-label={`Progression : étape ${stepNumber} sur ${steps.length}`} />
          {stepNumber === 1 && (
            <p className="text-muted-foreground">
              Bienvenue{user.fullName ? ` ${user.fullName}` : ""} ! Quelques questions pour personnaliser vos contenus.
              Vous pourrez tout modifier plus tard.
            </p>
          )}
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{step.title}</CardTitle>
            <CardDescription>{step.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <BrandSectionForm
              key={section}
              section={section}
              profile={profile}
              mode="wizard"
              logoUrl={logoUrl}
              submitLabel={stepNumber === steps.length ? "Terminer" : "Continuer"}
              secondaryAction={
                stepNumber > 1 ? (
                  <Button asChild variant="ghost">
                    <Link href={`/bienvenue?etape=${stepNumber - 1}`}>Retour</Link>
                  </Button>
                ) : null
              }
            />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
