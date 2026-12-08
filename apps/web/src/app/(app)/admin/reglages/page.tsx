import type { Metadata } from "next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/features/admin/auth";
import { getSettings } from "@/features/admin/queries";
import { saveSettingAction } from "@/features/admin/actions";
import { SETTINGS } from "@/features/admin/schemas";
import {
  AdminNotice,
  AdminTabs,
  Panel,
  dateTime,
} from "@/features/admin/components/admin-ui";

export const metadata: Metadata = { title: "Réglages — Administration" };

export default async function AdminSettings({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; erreur?: string }>;
}) {
  const user = await requireStaff();
  const sp = await searchParams;
  const rows = await getSettings();
  const canWrite = user.platformRole === "admin";
  return (
    <>
      <PageHeader
        title="Réglages"
        description="Paramètres de la plateforme, modifiables sans toucher au code."
      />
      <AdminTabs current="/admin/reglages" />
      <AdminNotice ok={sp.ok} error={sp.erreur} />
      {(Object.keys(SETTINGS) as (keyof typeof SETTINGS)[]).map((key) => {
        const def = SETTINGS[key];
        const row = rows.find((r) => r.key === key);
        return (
          <Panel
            key={key}
            title={def.label}
            description={def.help}
            testId={`reglage-${key}`}
          >
            <form
              action={saveSettingAction}
              className="flex flex-wrap items-end gap-3"
            >
              <input type="hidden" name="key" value={key} />
              <div className="space-y-1.5">
                <Label htmlFor={key}>Valeur</Label>
                <Input
                  id={key}
                  name="value"
                  inputMode="decimal"
                  className="w-32"
                  defaultValue={String(row?.value ?? "")}
                  required
                />
              </div>
              <SubmitButton disabled={!canWrite}>Enregistrer</SubmitButton>
              {row && (
                <span className="text-xs text-muted-foreground">
                  Modifié le {dateTime(row.updated_at)}
                </span>
              )}
            </form>
          </Panel>
        );
      })}
    </>
  );
}
