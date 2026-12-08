import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import { listAudit } from "@/features/admin/queries";
import {
  AdminTabs,
  Panel,
  Table,
  dateTime,
  nf,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Journal — Administration" };

const LABELS: Record<string, string> = {
  "credits.adjust": "Ajustement de crédits",
  "subscription.assign_manual": "Accompagnement attribué",
  "subscription.end_manual": "Accompagnement terminé",
  "organization.suspend": "Entreprise suspendue",
  "organization.reactivate": "Entreprise réactivée",
  "user.suspend": "Compte suspendu",
  "user.reactivate": "Compte réactivé",
  "user.platform_role": "Rôle d'administration modifié",
  "plan.create": "Offre créée",
  "plan.update": "Offre modifiée",
  "operation_cost.update": "Prix d'une action modifié",
  "setting.update": "Réglage modifié",
};

function summary(meta: unknown): string {
  if (!meta || typeof meta !== "object") return "";
  const m = meta as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof m.amount === "number")
    parts.push(`${m.amount > 0 ? "+" : ""}${m.amount} crédits`);
  if (typeof m.reason === "string" && m.reason) parts.push(m.reason);
  if (typeof m.plan === "string") parts.push(`offre ${m.plan}`);
  if (typeof m.email === "string") parts.push(String(m.email));
  if (typeof m.role === "string") parts.push(`rôle ${m.role}`);
  if (
    m.after &&
    typeof m.after === "object" &&
    "credits" in (m.after as object)
  )
    parts.push(`${(m.after as { credits: number }).credits} crédits`);
  if (m.after !== undefined && typeof m.after !== "object")
    parts.push(`→ ${String(m.after)}`);
  return parts.join(" · ");
}

export default async function AdminJournal({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; page?: string }>;
}) {
  await requireStaff();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const action = (sp.action ?? "").replace(/[^a-z_.]/g, "").slice(0, 60);
  const { rows, total } = await listAudit(
    { action: action || undefined },
    page,
  );
  const pages = Math.max(1, Math.ceil(total / 50));
  return (
    <>
      <PageHeader
        title="Journal d'audit"
        description={`${nf(total)} action(s) d'administration enregistrée(s). Ce journal ne peut pas être modifié depuis l'application.`}
      />
      <AdminTabs current="/admin/journal" />
      <form className="flex max-w-md gap-2" role="search">
        <Input
          name="action"
          defaultValue={action}
          placeholder="Filtrer : credits, plan, user…"
          aria-label="Filtrer par type d'action"
        />
        <Button type="submit" variant="outline">
          Filtrer
        </Button>
      </form>
      <Panel title="Dernières actions" testId="journal">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune action enregistrée.
          </p>
        ) : (
          <Table
            caption="Journal d'audit"
            head={["Date", "Par", "Action", "Entreprise", "Détail"]}
          >
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{dateTime(r.created_at)}</td>
                <td className="max-w-48 truncate">{r.actorEmail ?? "—"}</td>
                <td>{LABELS[r.action] ?? r.action}</td>
                <td>
                  {r.organization_id ? (
                    <Link
                      href={`/admin/entreprises/${r.organization_id}`}
                      className="text-turquoise-strong underline-offset-4 hover:underline"
                    >
                      {r.organization?.name ?? "—"}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="max-w-80 truncate">{summary(r.metadata)}</td>
              </tr>
            ))}
          </Table>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="mt-4 flex gap-3 text-sm">
            {page > 1 && (
              <Link
                href={`/admin/journal?page=${page - 1}${action ? `&action=${action}` : ""}`}
              >
                ← Précédent
              </Link>
            )}
            <span>
              Page {page} / {pages}
            </span>
            {page < pages && (
              <Link
                href={`/admin/journal?page=${page + 1}${action ? `&action=${action}` : ""}`}
              >
                Suivant →
              </Link>
            )}
          </nav>
        )}
      </Panel>
    </>
  );
}
