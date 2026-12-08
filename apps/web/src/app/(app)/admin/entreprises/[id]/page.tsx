import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import {
  accessModeLabels,
  subscriptionStatusLabels,
  type AccessMode,
} from "@content-assistant/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { NativeSelect } from "@/components/forms/native-select";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import { getOrganizationDetail } from "@/features/admin/queries";
import {
  adjustCreditsAction,
  assignManualAction,
  endManualAction,
  setOrganizationStatusAction,
  setUserStatusAction,
} from "@/features/admin/actions";
import {
  AdminNotice,
  AdminTabs,
  Kpi,
  Panel,
  Table,
  date,
  dateTime,
  nf,
  usd,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Entreprise — Administration" };

const LIVE = [
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "incomplete",
  "paused",
];
const TX: Record<string, string> = {
  grant_subscription: "Abonnement",
  grant_manual: "Offert",
  purchase: "Achat",
  capture: "Consommation",
  refund: "Remboursement",
  adjustment: "Ajustement",
  expiry: "Expiration",
};

export default async function AdminOrganization({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; erreur?: string }>;
}) {
  const user = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const d = await getOrganizationDetail(id);
  if (!d) notFound();
  const canWrite = user.platformRole === "admin";
  const live = d.subscriptions.find((s) => LIVE.includes(s.status));

  return (
    <>
      <PageHeader
        title={d.org.name}
        description={`Inscrite le ${date(d.org.created_at)} · ${accessModeLabels[d.org.access_mode as AccessMode]}`}
      />
      <AdminTabs current="/admin/entreprises" />
      <p className="text-sm">
        <Link
          href="/admin/entreprises"
          className="text-turquoise-strong underline-offset-4 hover:underline"
        >
          ← Toutes les entreprises
        </Link>
      </p>
      <AdminNotice ok={sp.ok} error={sp.erreur} />
      {d.org.status === "suspended" && (
        <p
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          data-testid="entreprise-suspendue"
        >
          <strong>Entreprise suspendue</strong> —{" "}
          {d.org.suspended_reason ?? "sans motif"}
        </p>
      )}

      <section
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Chiffres de l'entreprise"
      >
        <Kpi
          testId="admin-solde"
          label="Crédits disponibles"
          value={nf(d.wallet.balance)}
          hint={
            d.wallet.reserved ? `${nf(d.wallet.reserved)} en cours` : undefined
          }
        />
        <Kpi
          label="Abonnement"
          value={live ? (live.plan?.name ?? "—") : "Aucun"}
          hint={
            live
              ? `${subscriptionStatusLabels[live.status] ?? live.status} · ${live.source === "manual" ? "accompagnement" : "Stripe"}`
              : undefined
          }
        />
        <Kpi
          label="Créations IA (30 j)"
          value={nf(d.usage.calls)}
          hint={`${nf(d.usage.failed)} échec(s) · ${nf(d.usage.credits)} crédits`}
        />
        <Kpi label="Coût IA (30 j)" value={usd(d.usage.costUsd)} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Ajuster les crédits"
          description="Geste commercial (+) ou correction (−). Motif obligatoire, tracé dans le journal."
        >
          <form
            action={adjustCreditsAction}
            className="space-y-3"
            data-testid="form-credits"
          >
            <input type="hidden" name="orgId" value={d.org.id} />
            <input type="hidden" name="key" value={randomUUID()} />
            <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="amount">Crédits</Label>
                <Input
                  id="amount"
                  name="amount"
                  type="number"
                  step="1"
                  required
                  placeholder="+50 ou -20"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reason">Motif</Label>
                <Input
                  id="reason"
                  name="reason"
                  required
                  minLength={3}
                  maxLength={300}
                  placeholder="Ex. : geste commercial suite à un bug"
                />
              </div>
            </div>
            <SubmitButton disabled={!canWrite}>Enregistrer</SubmitButton>
          </form>
        </Panel>

        <Panel
          title="Accès « accompagnement »"
          description="Accès sans paiement en ligne, crédits rechargés chaque mois automatiquement."
        >
          {live?.source === "manual" ? (
            <form action={endManualAction} className="space-y-3">
              <input type="hidden" name="orgId" value={d.org.id} />
              <p className="text-sm">
                Offre <strong>{live.plan?.name}</strong>, prochaine recharge le{" "}
                {date(live.current_period_end)}.
              </p>
              <SubmitButton variant="outline" disabled={!canWrite}>
                Terminer l&apos;accompagnement
              </SubmitButton>
            </form>
          ) : live?.source === "stripe" ? (
            <p className="text-sm text-muted-foreground">
              Cette entreprise a un abonnement payant en cours (géré par
              Stripe).
            </p>
          ) : (
            <form
              action={assignManualAction}
              className="space-y-3"
              data-testid="form-accompagnement"
            >
              <input type="hidden" name="orgId" value={d.org.id} />
              <div className="space-y-1.5">
                <Label htmlFor="plan">Offre</Label>
                <NativeSelect
                  id="plan"
                  name="plan"
                  defaultValue="accompagnement"
                >
                  {d.plans.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="notes">Note interne (facultatif)</Label>
                <Input
                  id="notes"
                  name="notes"
                  maxLength={1000}
                  placeholder="Ex. : contrat d'accompagnement 2027"
                />
              </div>
              <SubmitButton disabled={!canWrite}>
                Attribuer l&apos;accès
              </SubmitButton>
            </form>
          )}
        </Panel>
      </div>

      <Panel title="Membres" testId="membres">
        <Table
          caption="Membres de l'entreprise"
          head={["E-mail", "Nom", "Rôle", "Dernière connexion", "Compte"]}
        >
          {d.members.map((m) => (
            <tr key={m.user_id}>
              <td className="max-w-64 truncate">
                {m.email}
                {m.platform_role !== "user" && (
                  <Badge variant="secondary" className="ml-2">
                    {m.platform_role}
                  </Badge>
                )}
              </td>
              <td>{m.full_name ?? "—"}</td>
              <td>
                {m.role === "owner"
                  ? "Propriétaire"
                  : m.role === "admin"
                    ? "Administrateur"
                    : "Membre"}
              </td>
              <td className="whitespace-nowrap">
                {dateTime(m.last_sign_in_at)}
              </td>
              <td>
                <form
                  action={setUserStatusAction}
                  className="flex items-center gap-2"
                >
                  <input type="hidden" name="orgId" value={d.org.id} />
                  <input type="hidden" name="userId" value={m.user_id} />
                  <input
                    type="hidden"
                    name="status"
                    value={m.status === "active" ? "suspended" : "active"}
                  />
                  {m.status !== "active" && (
                    <Badge variant="destructive">Suspendu</Badge>
                  )}
                  <SubmitButton
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    disabled={!canWrite || m.user_id === user.id}
                  >
                    {m.status === "active" ? "Suspendre" : "Réactiver"}
                  </SubmitButton>
                </form>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel
        title="Historique des crédits"
        description="30 derniers mouvements (hors réservations)."
      >
        <Table
          caption="Historique des crédits"
          head={["Date", "Type", "Détail", "Crédits", "Solde"]}
        >
          {d.history.map((t) => (
            <tr key={t.id}>
              <td className="whitespace-nowrap">{dateTime(t.created_at)}</td>
              <td>{TX[t.type] ?? t.type}</td>
              <td className="max-w-72 truncate">
                {t.reason ?? t.operation_key ?? "—"}
              </td>
              <td className="tabular-nums">
                {t.type === "capture"
                  ? `−${nf(t.credits)}`
                  : `${t.amount > 0 ? "+" : ""}${nf(t.amount)}`}
              </td>
              <td className="tabular-nums text-muted-foreground">
                {nf(t.balance_after)}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel
        title={
          d.org.status === "suspended"
            ? "Réactiver l'entreprise"
            : "Suspendre l'entreprise"
        }
        description="Une entreprise suspendue ne peut plus utiliser l'IA ni modifier ses contenus. L'abonnement Stripe n'est pas résilié automatiquement."
      >
        <form
          action={setOrganizationStatusAction}
          className="flex flex-wrap items-end gap-3"
          data-testid="form-suspension"
        >
          <input type="hidden" name="orgId" value={d.org.id} />
          <input
            type="hidden"
            name="status"
            value={d.org.status === "suspended" ? "active" : "suspended"}
          />
          {d.org.status !== "suspended" && (
            <div className="min-w-64 flex-1 space-y-1.5">
              <Label htmlFor="reason-suspend">Motif</Label>
              <Input
                id="reason-suspend"
                name="reason"
                maxLength={500}
                placeholder="Ex. : usage abusif"
              />
            </div>
          )}
          <SubmitButton
            variant={d.org.status === "suspended" ? "default" : "destructive"}
            disabled={!canWrite}
          >
            {d.org.status === "suspended" ? "Réactiver" : "Suspendre"}
          </SubmitButton>
        </form>
      </Panel>
    </>
  );
}
