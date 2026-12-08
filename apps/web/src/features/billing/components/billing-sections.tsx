import { Check, ExternalLink, FileText, Sparkles } from "lucide-react";
import { subscriptionStatusLabels } from "@content-assistant/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SubmitButton } from "@/components/forms/submit-button";
import { cn } from "@/lib/utils";
import { openPortalAction, startCheckoutAction } from "../actions";
import type { BillingData, HistoryRow, InvoiceRow, PlanCard } from "../queries";

export const VAT_NOTE = "Prix nets — TVA non applicable, art. 293 B du CGI.";

const nf = (n: number) => n.toLocaleString("fr-FR");
const dateFr = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});
const dateShort = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Paris",
});

export function formatPrice(cents: number, currency = "eur"): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** Situation actuelle : solde, offre, prochaine échéance. */
export function CurrentPlan({
  data,
  canManage,
}: {
  data: BillingData;
  canManage: boolean;
}) {
  const sub = data.subscription;
  return (
    <Card data-testid="abonnement-actuel">
      <CardHeader>
        <CardDescription className="font-medium">
          Votre situation
        </CardDescription>
        <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
          {sub
            ? sub.planName
            : data.accessMode === "trial"
              ? "Essai gratuit"
              : "Aucune offre"}
          {sub && (
            <Badge variant={sub.status === "active" ? "secondary" : "outline"}>
              {subscriptionStatusLabels[sub.status] ?? sub.status}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-sm text-muted-foreground">Crédits disponibles</p>
          <p
            className="text-3xl font-semibold tabular-nums"
            data-testid="solde-credits"
          >
            {nf(data.wallet.balance)}
          </p>
          {data.wallet.reserved > 0 && (
            <p className="text-sm text-muted-foreground">
              {nf(data.wallet.reserved)} en cours d&apos;utilisation
            </p>
          )}
        </div>
        <div className="text-sm">
          {sub?.source === "manual" && (
            <p>
              Accès inclus dans votre accompagnement : {nf(sub.monthlyCredits)}{" "}
              crédits par mois
              {sub.periodEnd && (
                <>
                  , prochaine recharge le{" "}
                  {dateFr.format(new Date(sub.periodEnd))}
                </>
              )}
              .
            </p>
          )}
          {sub?.source === "stripe" &&
            sub.cancelAtPeriodEnd &&
            sub.periodEnd && (
              <p data-testid="fin-abonnement">
                Résiliation programmée : votre offre reste active jusqu&apos;au{" "}
                {dateFr.format(new Date(sub.periodEnd))}. Vos crédits restants
                restent utilisables ensuite.
              </p>
            )}
          {sub?.source === "stripe" &&
            !sub.cancelAtPeriodEnd &&
            sub.periodEnd && (
              <p>
                {nf(sub.monthlyCredits)} crédits par mois. Prochain
                renouvellement le {dateFr.format(new Date(sub.periodEnd))}.
              </p>
            )}
          {sub?.status === "past_due" && (
            <p className="mt-2 font-medium text-destructive">
              Le dernier paiement a échoué. Mettez à jour votre carte pour
              garder votre offre.
            </p>
          )}
          {!sub && (
            <p className="text-muted-foreground">
              Choisissez une offre ci-dessous pour recevoir des crédits chaque
              mois. Sans engagement, résiliable à tout moment.
            </p>
          )}
        </div>
      </CardContent>
      {sub?.source === "stripe" && data.hasStripeCustomer && canManage && (
        <CardFooter className="flex-wrap gap-2">
          <form action={openPortalAction}>
            <SubmitButton pendingLabel="Ouverture…">
              Gérer mon abonnement
            </SubmitButton>
          </form>
          <p className="text-sm text-muted-foreground">
            Changer d&apos;offre, carte bancaire, factures ou résiliation.
          </p>
        </CardFooter>
      )}
    </Card>
  );
}

/** Les offres publiques (prix et crédits lus en base). */
export function PlansGrid({
  plans,
  data,
  canManage,
  paymentReady,
}: {
  plans: PlanCard[];
  data: BillingData;
  canManage: boolean;
  paymentReady: boolean;
}) {
  const sub = data.subscription;
  const stripeSub = sub?.source === "stripe";
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {plans.map((plan) => {
        const current = sub?.planCode === plan.code;
        return (
          <Card
            key={plan.id}
            data-testid={`offre-${plan.code}`}
            className={cn(
              "relative",
              plan.recommended && "border-turquoise ring-1 ring-turquoise",
            )}
          >
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2 text-lg">
                {plan.name}
                {plan.recommended && (
                  <Badge className="gap-1 bg-turquoise text-navy">
                    <Sparkles className="size-3" aria-hidden /> Recommandé
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>{plan.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 space-y-4">
              <p>
                <span className="text-3xl font-semibold tabular-nums">
                  {formatPrice(plan.price_cents ?? 0, plan.currency)}
                </span>
                <span className="text-muted-foreground"> / mois</span>
              </p>
              <ul className="space-y-2 text-sm">
                {plan.highlights.map((h) => (
                  <li key={h} className="flex gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-turquoise-strong"
                      aria-hidden
                    />
                    {h}
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              {current ? (
                <Button variant="outline" disabled className="w-full">
                  Votre offre actuelle
                </Button>
              ) : stripeSub ? (
                <form action={openPortalAction} className="w-full">
                  <SubmitButton
                    variant="outline"
                    className="w-full"
                    disabled={!canManage || !paymentReady}
                    pendingLabel="Ouverture…"
                  >
                    Passer à {plan.name}
                  </SubmitButton>
                </form>
              ) : (
                <form action={startCheckoutAction} className="w-full">
                  <input type="hidden" name="plan" value={plan.code} />
                  <SubmitButton
                    className="w-full"
                    variant={plan.recommended ? "default" : "outline"}
                    disabled={!canManage || !paymentReady}
                    pendingLabel="Redirection vers le paiement…"
                  >
                    Choisir {plan.name}
                  </SubmitButton>
                </form>
              )}
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}

/** Repères : ce que coûte chaque action, en crédits (lu en base). */
export function CostsTable({
  costs,
}: {
  costs: { label: string; credits: number }[];
}) {
  if (!costs.length) return null;
  return (
    <ul
      className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2"
      data-testid="couts-operations"
    >
      {costs.map((c) => (
        <li
          key={c.label}
          className="flex justify-between gap-4 border-b py-1.5"
        >
          <span>{c.label}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {c.credits} crédit{c.credits > 1 ? "s" : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CreditHistory({ rows }: { rows: HistoryRow[] }) {
  if (!rows.length)
    return (
      <p className="text-sm text-muted-foreground">
        Aucun mouvement pour le moment.
      </p>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="historique-credits">
        <caption className="sr-only">
          Historique des crédits (50 derniers mouvements)
        </caption>
        <thead className="text-left text-muted-foreground">
          <tr className="border-b">
            <th scope="col" className="py-2 pr-4 font-medium">
              Date
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Mouvement
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              Crédits
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0">
              <td className="py-2 pr-4 whitespace-nowrap tabular-nums">
                {dateShort.format(new Date(r.createdAt))}
              </td>
              <td className="py-2 pr-4">{r.label}</td>
              <td
                className={cn(
                  "py-2 text-right font-medium tabular-nums",
                  r.delta > 0
                    ? "text-turquoise-strong"
                    : "text-muted-foreground",
                )}
              >
                {r.delta > 0 ? "+" : r.delta < 0 ? "−" : ""}
                {nf(Math.abs(r.delta))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const INVOICE_STATUS: Record<string, string> = {
  paid: "Payée",
  open: "À payer",
  void: "Annulée",
  uncollectible: "Impayée",
};

export function InvoicesList({ invoices }: { invoices: InvoiceRow[] | null }) {
  if (invoices === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Les factures ne sont pas disponibles pour le moment.
      </p>
    );
  }
  if (!invoices.length)
    return (
      <p className="text-sm text-muted-foreground">
        Aucune facture pour le moment.
      </p>
    );
  return (
    <ul className="divide-y text-sm" data-testid="factures">
      {invoices.map((i) => {
        const link = i.pdf ?? i.url;
        return (
          <li
            key={i.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <span className="flex items-center gap-2">
              <FileText className="size-4 text-muted-foreground" aria-hidden />
              <span>
                {dateFr.format(new Date(i.date))}
                {i.number && (
                  <span className="text-muted-foreground">
                    {" "}
                    · n° {i.number}
                  </span>
                )}
              </span>
            </span>
            <span className="flex items-center gap-3">
              <span className="tabular-nums">
                {formatPrice(i.amountCents, i.currency)}
              </span>
              <Badge variant="outline">
                {INVOICE_STATUS[i.status ?? ""] ?? i.status}
              </Badge>
              {link && (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-turquoise-strong underline-offset-4 hover:underline"
                >
                  Télécharger <ExternalLink className="size-3" aria-hidden />
                  <span className="sr-only">(nouvel onglet)</span>
                </a>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
