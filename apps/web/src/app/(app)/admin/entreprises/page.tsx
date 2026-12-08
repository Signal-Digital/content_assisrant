import type { Metadata } from "next";
import Link from "next/link";
import {
  accessModeLabels,
  subscriptionStatusLabels,
  type AccessMode,
} from "@content-assistant/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import { listOrganizations } from "@/features/admin/queries";
import {
  AdminTabs,
  Panel,
  Table,
  date,
  nf,
  usd,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Entreprises — Administration" };

export default async function AdminOrganizations({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requireStaff();
  const params = await searchParams;
  const q = (params.q ?? "").slice(0, 100);
  const page = Math.max(1, Number(params.page) || 1);
  const { rows, total } = await listOrganizations(q, page);
  const pages = Math.max(1, Math.ceil(total / 50));
  const link = (p: number) =>
    `/admin/entreprises?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Entreprises"
        description={`${nf(total)} entreprise(s)${q ? ` pour « ${q} »` : ""}.`}
      />
      <AdminTabs current="/admin/entreprises" />
      <form className="flex max-w-md gap-2" role="search">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Nom de l'entreprise ou e-mail"
          aria-label="Rechercher une entreprise"
        />
        <Button type="submit" variant="outline">
          Rechercher
        </Button>
      </form>
      <Panel title="Liste" testId="liste-entreprises">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune entreprise.</p>
        ) : (
          <Table
            caption="Entreprises"
            head={[
              "Entreprise",
              "Propriétaire",
              "Accès",
              "Crédits",
              "Coût IA 30 j",
              "Inscription",
            ]}
          >
            {rows.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link
                    href={`/admin/entreprises/${o.id}`}
                    className="font-medium text-turquoise-strong underline-offset-4 hover:underline"
                  >
                    {o.name}
                  </Link>
                  {o.status === "suspended" && (
                    <Badge variant="destructive" className="ml-2">
                      Suspendue
                    </Badge>
                  )}
                </td>
                <td className="max-w-56 truncate">{o.owner_email ?? "—"}</td>
                <td>
                  {o.plan_name &&
                  o.subscription_status &&
                  [
                    "active",
                    "trialing",
                    "past_due",
                    "unpaid",
                    "incomplete",
                    "paused",
                  ].includes(o.subscription_status)
                    ? `${o.plan_name} · ${subscriptionStatusLabels[o.subscription_status] ?? o.subscription_status}`
                    : accessModeLabels[o.access_mode as AccessMode]}
                </td>
                <td className="tabular-nums">{nf(o.balance)}</td>
                <td className="tabular-nums">
                  {usd(Number(o.ai_cost_usd_30d))}
                </td>
                <td className="whitespace-nowrap">{date(o.created_at)}</td>
              </tr>
            ))}
          </Table>
        )}
        {pages > 1 && (
          <nav
            aria-label="Pagination"
            className="mt-4 flex items-center gap-3 text-sm"
          >
            {page > 1 && <Link href={link(page - 1)}>← Précédent</Link>}
            <span>
              Page {page} / {pages}
            </span>
            {page < pages && <Link href={link(page + 1)}>Suivant →</Link>}
          </nav>
        )}
      </Panel>
    </>
  );
}
