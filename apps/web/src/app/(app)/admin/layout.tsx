import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isStaff } from "@/features/admin/auth";

export const dynamic = "force-dynamic";

/** Espace réservé à l'équipe Brio. Chaque page vérifie en plus la double authentification. */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  if (!isStaff(user.platformRole)) redirect("/tableau-de-bord");
  return <div className="space-y-6">{children}</div>;
}
