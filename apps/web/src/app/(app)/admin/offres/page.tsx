import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import { listPlans } from "@/features/admin/queries";
import { PlanForm } from "@/features/admin/components/plan-form";
import {
  AdminNotice,
  AdminTabs,
  Panel,
  eur,
  nf,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Offres — Administration" };

export default async function AdminPlans({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; erreur?: string }>;
}) {
  const user = await requireStaff();
  const sp = await searchParams;
  const plans = (await listPlans()).filter((p) => !p.code.startsWith("e2e-"));
  const canWrite = user.platformRole === "admin";
  return (
    <>
      <PageHeader
        title="Offres"
        description="Prix nets (franchise en base de TVA). Un changement de prix s'applique aux nouvelles souscriptions ; les abonnés actuels gardent leur prix."
      />
      <AdminTabs current="/admin/offres" />
      <AdminNotice ok={sp.ok} error={sp.erreur} />
      {plans.map((plan) => (
        <Panel
          key={plan.id}
          title={`${plan.name} — ${plan.price_cents != null ? `${eur(plan.price_cents)} / mois` : "sans paiement en ligne"} · ${nf(plan.monthly_credits)} crédits`}
          testId={`offre-admin-${plan.code}`}
        >
          <div className="mb-3 flex flex-wrap gap-2">
            {plan.is_public ? (
              <Badge variant="secondary">Affichée</Badge>
            ) : (
              <Badge variant="outline">Non affichée</Badge>
            )}
            {!plan.is_active && <Badge variant="destructive">Désactivée</Badge>}
            {plan.stripe_price_id && (
              <Badge variant="outline">Liée à Stripe</Badge>
            )}
          </div>
          <PlanForm plan={plan} canWrite={canWrite} />
        </Panel>
      ))}
      <Panel title="Nouvelle offre">
        <PlanForm canWrite={canWrite} />
      </Panel>
    </>
  );
}
