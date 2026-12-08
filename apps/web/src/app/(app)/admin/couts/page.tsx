import type { Metadata } from "next";
import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/forms/submit-button";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import {
  getAiCosts,
  getOverview,
  listOperationCosts,
  topCostOrganizations,
} from "@/features/admin/queries";
import { saveOperationCostAction } from "@/features/admin/actions";
import {
  AdminNotice,
  AdminTabs,
  Panel,
  Table,
  nf,
  usd,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Coûts et IA — Administration" };

export default async function AdminCosts({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; erreur?: string; jours?: string }>;
}) {
  const user = await requireStaff();
  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp.jours)) ? Number(sp.jours) : 30;
  const [{ operations, pricing }, costs, top, overview] = await Promise.all([
    listOperationCosts(),
    getAiCosts(days),
    topCostOrganizations(days),
    getOverview(),
  ]);
  const canWrite = user.platformRole === "admin";
  const ops = operations;
  // Coût moyen réel d'un appel réussi, par opération : base pour fixer le prix en crédits.
  const avg = new Map<string, number>();
  for (const c of costs) {
    const ok = Number(c.calls) - Number(c.failed);
    if (ok > 0) avg.set(c.operation_key, Number(c.cost_usd) / ok);
  }

  return (
    <>
      <PageHeader
        title="Coûts et IA"
        description="Prix en crédits de chaque action, et ce que l'IA vous coûte réellement."
      />
      <AdminTabs current="/admin/couts" />
      <AdminNotice ok={sp.ok} error={sp.erreur} />

      <Panel
        title="Prix des actions en crédits"
        description="Modifiable à tout moment, sans toucher au code. Le coût moyen réel aide à garder une marge."
        testId="couts-actions"
      >
        <Table
          caption="Prix des actions en crédits"
          head={[
            "Action",
            "Modèle",
            "Coût réel moyen",
            "Crédits",
            "Active",
            "",
          ]}
        >
          {ops.map((o) => {
            const formId = `op-${o.operation_key.replace(/\./g, "-")}`;
            return (
              <tr key={o.operation_key}>
                <td>
                  <Input
                    form={formId}
                    name="label"
                    defaultValue={o.label}
                    aria-label={`Libellé de ${o.operation_key}`}
                    className="h-8 min-w-56"
                  />
                  <span className="mt-1 block font-mono text-xs text-muted-foreground">
                    {o.operation_key}
                  </span>
                </td>
                <td className="text-xs">{o.model ?? "—"}</td>
                <td className="tabular-nums">
                  {avg.has(o.operation_key)
                    ? usd(avg.get(o.operation_key)!)
                    : "—"}
                </td>
                <td>
                  <Input
                    form={formId}
                    name="credits"
                    type="number"
                    min={0}
                    defaultValue={o.credits}
                    className="h-8 w-20"
                    aria-label={`Crédits pour ${o.label}`}
                  />
                </td>
                <td>
                  <Checkbox
                    form={formId}
                    name="is_active"
                    defaultChecked={o.is_active}
                    aria-label={`${o.label} active`}
                  />
                </td>
                <td>
                  <form id={formId} action={saveOperationCostAction}>
                    <input
                      type="hidden"
                      name="operation_key"
                      value={o.operation_key}
                    />
                    <SubmitButton
                      variant="outline"
                      className="h-8 px-3"
                      disabled={!canWrite}
                    >
                      Enregistrer
                    </SubmitButton>
                  </form>
                </td>
              </tr>
            );
          })}
        </Table>
        <p className="mt-3 text-xs text-muted-foreground">
          Repère : l&apos;offre Pro vend 400 crédits 39 € ; un crédit rapporte
          donc environ 0,10 €. Coût IA actuel : taux de{" "}
          {overview.usd_to_eur_rate} € pour 1 $.
        </p>
      </Panel>

      <nav aria-label="Période" className="flex gap-3 text-sm">
        Période :
        {[7, 30, 90].map((n) => (
          <Link
            key={n}
            href={`/admin/couts?jours=${n}`}
            aria-current={n === days ? "true" : undefined}
            className={
              n === days
                ? "font-semibold"
                : "text-turquoise-strong underline-offset-4 hover:underline"
            }
          >
            {n} jours
          </Link>
        ))}
      </nav>

      <Panel
        title={`Coût IA par fournisseur, modèle et action (${days} jours)`}
        testId="couts-modeles"
      >
        {costs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun appel sur la période.
          </p>
        ) : (
          <Table
            caption="Coûts IA"
            head={[
              "Fournisseur",
              "Modèle",
              "Action",
              "Appels",
              "Échecs",
              "Durée moy.",
              "Crédits",
              "Coût",
            ]}
          >
            {costs.map((c) => (
              <tr key={`${c.provider}-${c.model}-${c.operation_key}`}>
                <td>{c.provider}</td>
                <td className="text-xs">{c.model}</td>
                <td className="font-mono text-xs">{c.operation_key}</td>
                <td className="tabular-nums">{nf(Number(c.calls))}</td>
                <td className="tabular-nums">{nf(Number(c.failed))}</td>
                <td className="tabular-nums">
                  {c.avg_latency_ms != null
                    ? `${(Number(c.avg_latency_ms) / 1000).toFixed(1)} s`
                    : "—"}
                </td>
                <td className="tabular-nums">{nf(Number(c.credits))}</td>
                <td className="tabular-nums">{usd(Number(c.cost_usd))}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title={`Clients les plus coûteux (${days} jours)`}>
        {top.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun appel sur la période.
          </p>
        ) : (
          <Table
            caption="Clients les plus coûteux"
            head={["Entreprise", "Appels", "Crédits", "Coût IA"]}
          >
            {top.map((t) => (
              <tr key={t.id}>
                <td>
                  <Link
                    href={`/admin/entreprises/${t.id}`}
                    className="text-turquoise-strong underline-offset-4 hover:underline"
                  >
                    {t.name}
                  </Link>
                </td>
                <td className="tabular-nums">{nf(t.calls)}</td>
                <td className="tabular-nums">{nf(t.credits)}</td>
                <td className="tabular-nums">{usd(t.cost)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel
        title="Tarifs des modèles enregistrés"
        description="Tarifs publics des fournisseurs, utilisés pour estimer les coûts (dollars)."
      >
        <Table
          caption="Tarifs des modèles"
          head={[
            "Fournisseur",
            "Modèle",
            "Entrée / M jetons",
            "Sortie / M jetons",
            "Par image",
            "Par minute",
          ]}
        >
          {pricing.map((m) => (
            <tr key={m.model}>
              <td>{m.provider}</td>
              <td className="text-xs">{m.model}</td>
              <td className="tabular-nums">
                {Number(m.input_usd_per_mtok)
                  ? usd(Number(m.input_usd_per_mtok))
                  : "—"}
              </td>
              <td className="tabular-nums">
                {Number(m.output_usd_per_mtok)
                  ? usd(Number(m.output_usd_per_mtok))
                  : "—"}
              </td>
              <td className="tabular-nums">
                {Number(m.usd_per_image) > 0 ? usd(Number(m.usd_per_image)) : "—"}
              </td>
              <td className="tabular-nums">
                {Number(m.usd_per_minute) > 0 ? usd(Number(m.usd_per_minute)) : "—"}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
