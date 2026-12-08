import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { SubmitButton } from "@/components/forms/submit-button";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import { listStaff } from "@/features/admin/queries";
import { setPlatformRoleAction } from "@/features/admin/actions";
import {
  AdminNotice,
  AdminTabs,
  Panel,
  Table,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Équipe — Administration" };

export default async function AdminTeam({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; erreur?: string }>;
}) {
  const user = await requireStaff();
  const sp = await searchParams;
  const staff = await listStaff();
  const canWrite = user.platformRole === "admin";
  return (
    <>
      <PageHeader
        title="Équipe"
        description="Personnes ayant accès à l'administration. La double authentification leur est demandée."
      />
      <AdminTabs current="/admin/equipe" />
      <AdminNotice ok={sp.ok} error={sp.erreur} />
      <Panel title="Accès actuels" testId="equipe">
        <Table
          caption="Équipe"
          head={["E-mail", "Nom", "Rôle", "Double authentification"]}
        >
          {staff.map((s) => (
            <tr key={s.user_id}>
              <td>{s.email}</td>
              <td>{s.full_name ?? "—"}</td>
              <td>
                <Badge
                  variant={
                    s.platform_role === "admin" ? "default" : "secondary"
                  }
                >
                  {s.platform_role === "admin"
                    ? "Administrateur"
                    : "Support (lecture seule)"}
                </Badge>
              </td>
              <td>{s.has_mfa ? "Activée" : "Pas encore activée"}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel
        title="Donner ou retirer un accès"
        description="La personne doit déjà avoir un compte Brio."
      >
        <form
          action={setPlatformRoleAction}
          className="flex flex-wrap items-end gap-3"
          data-testid="form-role"
        >
          <div className="min-w-64 flex-1 space-y-1.5">
            <Label htmlFor="email">Adresse e-mail du compte</Label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="role">Rôle</Label>
            <NativeSelect id="role" name="role" defaultValue="support">
              <option value="support">Support (consultation)</option>
              <option value="admin">Administrateur</option>
              <option value="user">Aucun accès</option>
            </NativeSelect>
          </div>
          <SubmitButton disabled={!canWrite}>Enregistrer</SubmitButton>
        </form>
      </Panel>
    </>
  );
}
