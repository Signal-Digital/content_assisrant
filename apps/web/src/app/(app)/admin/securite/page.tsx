import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Panel } from "@/features/admin/components/admin-ui";
import { MfaPanel } from "@/features/admin/components/mfa-panel";

export const metadata: Metadata = { title: "Sécurité de l'administration" };

export default function AdminSecurityPage() {
  return (
    <>
      <PageHeader
        title="Administration"
        description="Accès réservé à l'équipe Brio."
      />
      <Panel
        title="Double authentification"
        description="Obligatoire pour accéder aux données des clients."
      >
        <MfaPanel />
      </Panel>
    </>
  );
}
