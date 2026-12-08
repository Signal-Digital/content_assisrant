import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PageHeader } from "@/components/layout/page-header";
import { canEditOrganization, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { stripeConfigured } from "@/lib/stripe";
import { SectionCard } from "@/features/dashboard/components/dashboard-blocks";
import { getBillingData, getInvoices } from "@/features/billing/queries";
import {
  CostsTable,
  CreditHistory,
  CurrentPlan,
  InvoicesList,
  PlansGrid,
  VAT_NOTE,
} from "@/features/billing/components/billing-sections";

export const metadata: Metadata = { title: "Abonnement et crédits" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  droits:
    "Seuls le propriétaire et les administrateurs de l'entreprise peuvent gérer l'abonnement.",
  indisponible:
    "Le paiement en ligne n'est pas encore ouvert. Réessayez un peu plus tard.",
  offre: "Cette offre n'est pas disponible.",
  suspendue:
    "Votre entreprise est suspendue. Contactez-nous pour réactiver votre compte.",
  "deja-abonne":
    "Vous avez déjà un abonnement : utilisez « Gérer mon abonnement » pour changer d'offre.",
  paiement:
    "La page de paiement n'a pas pu s'ouvrir. Réessayez dans un instant.",
  portail:
    "L'espace de gestion de l'abonnement n'a pas pu s'ouvrir. Réessayez dans un instant.",
};

export default async function SubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string; paiement?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const supabase = await createClient();
  const [data, costs] = await Promise.all([
    getBillingData(user.organization.id),
    supabase
      .from("credit_operation_costs")
      .select("label, credits")
      .eq("is_active", true)
      .order("credits"),
  ]);
  const canManage = canEditOrganization(user);
  const paymentReady = stripeConfigured();
  const error = params.erreur ? ERRORS[params.erreur] : undefined;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Abonnement et crédits"
        description="Chaque action d'IA consomme des crédits. Votre offre les recharge chaque mois."
      />

      {params.paiement === "ok" && (
        <Alert data-testid="paiement-ok">
          <CheckCircle2 aria-hidden />
          <AlertTitle>Merci, votre paiement est confirmé.</AlertTitle>
          <AlertDescription>
            Vos crédits sont ajoutés dans quelques secondes. Actualisez la page
            s&apos;ils n&apos;apparaissent pas encore.
          </AlertDescription>
        </Alert>
      )}
      {params.paiement === "annule" && (
        <Alert>
          <AlertCircle aria-hidden />
          <AlertTitle>Paiement annulé</AlertTitle>
          <AlertDescription>
            Aucun montant n&apos;a été prélevé.
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" data-testid="erreur-abonnement">
          <AlertCircle aria-hidden />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <CurrentPlan data={data} canManage={canManage} />

      <section aria-labelledby="offres-title" className="space-y-4">
        <div className="space-y-1">
          <h2 id="offres-title" className="text-xl font-semibold">
            Nos offres
          </h2>
          <p className="text-sm text-muted-foreground">
            Sans engagement. Les crédits non utilisés sont reportés au mois
            suivant, dans la limite indiquée. {VAT_NOTE}
          </p>
          {!paymentReady && (
            <p
              className="text-sm font-medium"
              data-testid="paiement-indisponible"
            >
              Le paiement en ligne ouvre très bientôt.
            </p>
          )}
          {paymentReady && !canManage && (
            <p className="text-sm text-muted-foreground">
              Seuls le propriétaire et les administrateurs de l&apos;entreprise
              peuvent souscrire.
            </p>
          )}
        </div>
        <PlansGrid
          plans={data.plans}
          data={data}
          canManage={canManage}
          paymentReady={paymentReady}
        />
      </section>

      <SectionCard
        id="couts"
        title="Ce que coûtent vos crédits"
        description="Vous n'êtes débité qu'en cas de succès."
      >
        <CostsTable costs={costs.data ?? []} />
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          id="historique"
          title="Historique des crédits"
          description="Les 50 derniers mouvements."
        >
          <CreditHistory rows={data.history} />
        </SectionCard>
        <SectionCard id="factures-section" title="Factures">
          <Suspense
            fallback={
              <p className="text-sm text-muted-foreground">
                Chargement des factures…
              </p>
            }
          >
            <Invoices organizationId={user.organization.id} />
          </Suspense>
        </SectionCard>
      </div>
    </div>
  );
}

async function Invoices({ organizationId }: { organizationId: string }) {
  return <InvoicesList invoices={await getInvoices(organizationId)} />;
}
