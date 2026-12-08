import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import { getAiCosts, getOverview } from "@/features/admin/queries";
import {
  AdminNotice,
  AdminTabs,
  Kpi,
  Panel,
  Table,
  eur,
  nf,
  usd,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Administration" };

export default async function AdminHome({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const [o, costs] = await Promise.all([getOverview(), getAiCosts(30)]);
  const costEurCents = Math.round(o.ai_cost_usd_30d * o.usd_to_eur_rate * 100);
  const margin = o.mrr_cents - costEurCents;
  const byProvider = new Map<string, number>();
  for (const c of costs)
    byProvider.set(
      c.provider,
      (byProvider.get(c.provider) ?? 0) + Number(c.cost_usd),
    );

  return (
    <>
      <PageHeader
        title="Administration"
        description={`Connecté en tant que ${user.platformRole === "admin" ? "administrateur" : "support (lecture seule)"}.`}
      />
      <AdminTabs current="/admin" />
      <AdminNotice
        error={
          params.erreur === "lecture-seule"
            ? "Votre rôle « support » ne permet que la consultation."
            : undefined
        }
      />

      <section
        aria-label="Chiffres clés"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Kpi
          testId="kpi-mrr"
          label="Revenu mensuel récurrent"
          value={eur(o.mrr_cents)}
          hint={`${nf(o.paying_orgs)} abonnement(s) payant(s)`}
        />
        <Kpi
          testId="kpi-marge"
          label="Marge estimée (30 j)"
          value={eur(margin)}
          hint={`Revenu mensuel − coût IA (${eur(costEurCents)}, taux ${o.usd_to_eur_rate})`}
        />
        <Kpi
          testId="kpi-clients"
          label="Entreprises"
          value={nf(o.total_orgs)}
          hint={`${nf(o.signups_30d)} inscription(s) en 30 j · ${nf(o.suspended_orgs)} suspendue(s)`}
        />
        <Kpi
          testId="kpi-actifs"
          label="Clients actifs (30 j)"
          value={nf(o.active_orgs_30d)}
          hint="Au moins une création réussie"
        />
        <Kpi
          label="Accompagnements"
          value={nf(o.manual_orgs)}
          hint="Accès sans paiement en ligne"
        />
        <Kpi
          label="Paiements en retard"
          value={nf(o.past_due_orgs)}
          hint="Stripe relance automatiquement"
        />
        <Kpi
          testId="kpi-cout-ia"
          label="Coût IA (30 j)"
          value={usd(o.ai_cost_usd_30d)}
          hint={`${nf(o.generations_30d)} appels · ${nf(o.failed_30d)} échec(s)`}
        />
        <Kpi
          label="Crédits consommés (30 j)"
          value={nf(o.credits_consumed_30d)}
          hint={`${nf(o.credits_outstanding)} crédits non utilisés chez les clients`}
        />
      </section>

      <Panel
        title="Coût IA par fournisseur (30 jours)"
        description="Estimation à partir des tarifs publics enregistrés en base."
      >
        {byProvider.size === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun appel ces 30 derniers jours.
          </p>
        ) : (
          <Table
            caption="Coût par fournisseur"
            head={["Fournisseur", "Coût estimé"]}
          >
            {[...byProvider.entries()].map(([p, c]) => (
              <tr key={p}>
                <td>{p}</td>
                <td className="tabular-nums">{usd(c)}</td>
              </tr>
            ))}
          </Table>
        )}
        <p className="mt-3 text-sm">
          <Link
            href="/admin/couts"
            className="text-turquoise-strong underline-offset-4 hover:underline"
          >
            Détail par modèle, opération et client
          </Link>
        </p>
      </Panel>
      <p className="text-xs text-muted-foreground">
        Marge indicative : hors frais Stripe, hébergement et TVA. Le coût IA est
        estimé à partir des jetons et des tarifs publics.
      </p>
    </>
  );
}
