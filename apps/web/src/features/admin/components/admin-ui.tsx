import Link from "next/link";
import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const nf = (n: number) => n.toLocaleString("fr-FR");
export const eur = (cents: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
export const usd = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: n < 1 ? 4 : 2,
  }).format(n);
const dt = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});
const d = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeZone: "Europe/Paris",
});
export const dateTime = (iso: string | null) =>
  iso ? dt.format(new Date(iso)) : "—";
export const date = (iso: string | null) =>
  iso ? d.format(new Date(iso)) : "—";

export const ADMIN_TABS = [
  { href: "/admin", label: "Vue d'ensemble" },
  { href: "/admin/entreprises", label: "Entreprises" },
  { href: "/admin/offres", label: "Offres" },
  { href: "/admin/couts", label: "Coûts et IA" },
  { href: "/admin/equipe", label: "Équipe" },
  { href: "/admin/reglages", label: "Réglages" },
  { href: "/admin/journal", label: "Journal" },
] as const;

export function AdminTabs({ current }: { current: string }) {
  return (
    <nav
      aria-label="Administration"
      className="-mx-1 flex gap-1 overflow-x-auto border-b pb-px"
    >
      {ADMIN_TABS.map((t) => {
        const active =
          t.href === "/admin"
            ? current === "/admin"
            : current.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-turquoise text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Message de retour d'une action (?ok=… ou ?erreur=…). */
export function AdminNotice({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <Alert
      variant={error ? "destructive" : "default"}
      data-testid={error ? "admin-erreur" : "admin-ok"}
    >
      {error ? <AlertCircle aria-hidden /> : <CheckCircle2 aria-hidden />}
      <AlertDescription>{error ?? ok}</AlertDescription>
    </Alert>
  );
}

export function Kpi({
  label,
  value,
  hint,
  testId,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  testId?: string;
}) {
  return (
    <Card className="gap-1 py-4" data-testid={testId}>
      <CardHeader className="px-4">
        <CardDescription className="font-medium">{label}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-1 px-4">
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export function Panel({
  title,
  description,
  children,
  testId,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Tableau simple, lisible et accessible. */
export function Table({
  caption,
  head,
  children,
}: {
  caption: string;
  head: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-left text-muted-foreground">
          <tr className="border-b">
            {head.map((h, i) => (
              <th
                key={h}
                scope="col"
                className={cn(
                  "py-2 pr-4 font-medium whitespace-nowrap",
                  i === head.length - 1 && "pr-0",
                )}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr:last-child]:border-0 [&_td]:py-2 [&_td]:pr-4 [&_td:last-child]:pr-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}
