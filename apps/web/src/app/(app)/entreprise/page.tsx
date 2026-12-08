import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/layout/page-header";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { getBrandProfile, getLogoUrl } from "@/features/brand/queries";
import { BrandSectionForm } from "@/features/brand/components/brand-section-form";
import type { BrandSection } from "@/features/brand/schemas";

export const metadata: Metadata = { title: "Profil entreprise" };

const sections: { key: BrandSection; title: string; description: string }[] = [
  { key: "entreprise", title: "Votre entreprise", description: "Nom, activité, localisation et présentation." },
  { key: "clientele", title: "Clients et objectifs", description: "Vos offres, votre clientèle et vos objectifs marketing." },
  { key: "style", title: "Style et réseaux", description: "Le ton de vos contenus et les réseaux utilisés." },
  { key: "identite", title: "Identité visuelle", description: "Logo et couleurs de votre marque." },
];

export default async function CompanyPage() {
  const user = await requireUser();
  const profile = await getBrandProfile(user.organization.id);
  const logoUrl = await getLogoUrl(profile?.logo_path ?? null);
  const readOnly = !canEditOrganization(user);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profil entreprise"
        description="Ces informations permettent à l'IA de créer des contenus adaptés à votre activité et à votre style."
      />
      {readOnly && (
        <Alert>
          <AlertDescription>Vous consultez ce profil en lecture seule.</AlertDescription>
        </Alert>
      )}
      {profile &&
        sections.map((s) => (
          <Card key={s.key} id={s.key}>
            <CardHeader>
              <CardTitle>{s.title}</CardTitle>
              <CardDescription>{s.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <BrandSectionForm section={s.key} profile={profile} mode="edit" readOnly={readOnly} logoUrl={logoUrl} />
            </CardContent>
          </Card>
        ))}
    </div>
  );
}
