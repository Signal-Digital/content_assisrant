import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Check, Circle, type LucideIcon } from "lucide-react";
import {
  accessModeLabels,
  contentFormatLabels,
  postStatusLabels,
  socialPlatformLabels,
  subscriptionStatusLabels,
  type AccessMode,
  type ContentFormat,
  type PostStatus,
  type SocialPlatform,
} from "@content-assistant/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, quoteFr } from "@/lib/utils";
import type { DashboardData } from "../queries";

const nf = (n: number) => n.toLocaleString("fr-FR");
const dateFr = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
const relative = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });

export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

/** Chiffre clé : libellé, valeur, précision. */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  href,
  testId,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  href?: string;
  testId: string;
}) {
  const body = (
    <Card className={cn("h-full gap-2 py-4 sm:gap-3 sm:py-5", href && "transition-shadow group-hover:shadow-md")} data-testid={testId}>
      <CardHeader className="flex flex-row items-start justify-between gap-2 px-4 sm:px-5">
        <CardDescription className="font-medium">{label}</CardDescription>
        <span className="hidden size-8 shrink-0 items-center justify-center rounded-lg bg-turquoise-soft text-turquoise-strong sm:flex">
          <Icon className="size-4" aria-hidden />
        </span>
      </CardHeader>
      <CardContent className="space-y-1 px-4 sm:px-5">
        <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
  return href ? (
    <Link href={href} className="group block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
      {body}
    </Link>
  ) : (
    body
  );
}

export function creditsHint(data: DashboardData): string {
  if (data.wallet.reserved > 0) return `${nf(data.wallet.reserved)} en cours d'utilisation`;
  if (data.subscription) return `${nf(data.subscription.monthlyCredits)} crédits par mois avec ${data.subscription.planName}`;
  return "Aucune offre active pour le moment";
}

export function SubscriptionValue({ data }: { data: DashboardData }) {
  if (data.subscription) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-xl sm:text-2xl">{data.subscription.planName}</span>
        <Badge variant={data.subscription.status === "active" ? "secondary" : "outline"} className="text-xs">
          {subscriptionStatusLabels[data.subscription.status] ?? data.subscription.status}
        </Badge>
      </span>
    );
  }
  const mode = data.accessMode as AccessMode;
  return <span className="text-xl sm:text-2xl">{mode === "none" ? "Aucune offre" : accessModeLabels[mode]}</span>;
}

export function subscriptionHint(data: DashboardData): string {
  if (data.subscription?.periodEnd) return `Renouvellement le ${dateFr.format(new Date(data.subscription.periodEnd))}`;
  if (data.subscription) return "Offre en cours";
  if (data.accessMode === "trial") return "Crédits offerts : choisissez une offre pour continuer ensuite";
  return "Découvrir les offres";
}

/** État vide pédagogique : ce qui apparaîtra ici et comment commencer. */
export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center">
      <span className="flex size-10 items-center justify-center rounded-xl bg-turquoise-soft text-turquoise-strong">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && (
        <Button asChild variant="outline" size="sm" className="mt-2">
          <Link href={action.href}>
            {action.label}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Button>
      )}
    </div>
  );
}

export function SectionCard({
  title,
  description,
  link,
  children,
  className,
  id,
}: {
  title: string;
  description?: string;
  link?: { label: string; href: string };
  children: ReactNode;
  className?: string;
  id: string;
}) {
  return (
    <Card className={className} aria-labelledby={`${id}-title`} role="region" data-testid={id}>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle id={`${id}-title`}>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {link && (
          <Button asChild variant="ghost" size="sm" className="shrink-0">
            <Link href={link.href}>{link.label}</Link>
          </Button>
        )}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function RecentPostsList({ posts }: { posts: DashboardData["recentPosts"] }) {
  return (
    <ul className="divide-y">
      {posts.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="truncate font-medium">{p.title}</p>
            <p className="text-sm text-muted-foreground">
              {socialPlatformLabels[p.platform as SocialPlatform]} · modifiée {timeAgo(p.updated_at)}
            </p>
          </div>
          <Badge variant={p.status === "final" ? "secondary" : "outline"} className="shrink-0">
            {postStatusLabels[p.status as PostStatus]}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function IdeasList({ ideas }: { ideas: DashboardData["ideas"] }) {
  return (
    <ul className="space-y-3">
      {ideas.map((idea) => (
        <li key={idea.id} className="rounded-lg border p-3">
          <p className="font-medium">
            {idea.is_favorite && <span className="sr-only">Favori : </span>}
            {idea.is_favorite && <span aria-hidden>★ </span>}
            {idea.title}
          </p>
          {idea.hook && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{quoteFr(idea.hook)}</p>}
          <p className="mt-2 flex flex-wrap gap-1.5">
            {idea.platform && <Badge variant="outline">{socialPlatformLabels[idea.platform as SocialPlatform]}</Badge>}
            {idea.format && <Badge variant="outline">{contentFormatLabels[idea.format as ContentFormat]}</Badge>}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Premiers pas, affichés tant que l'entreprise n'a encore rien créé. */
export function FirstSteps({ profileDone, hasIdeas, hasPosts }: { profileDone: boolean; hasIdeas: boolean; hasPosts: boolean }) {
  const steps = [
    { done: true, label: "Créer votre compte", href: null },
    { done: profileDone, label: "Compléter le profil de votre entreprise", href: "/entreprise" },
    { done: hasIdeas, label: "Trouver vos premières idées de publications", href: "/idees" },
    { done: hasPosts, label: "Rédiger votre première publication", href: "/redaction" },
    { done: false, label: "Créer un visuel ou une vidéo", href: "/studio-photo" },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <SectionCard
      id="premiers-pas"
      title="Vos premiers pas"
      description={`${doneCount} étape${doneCount > 1 ? "s" : ""} sur ${steps.length} — suivez le guide pour publier votre premier contenu.`}
    >
      <ol className="space-y-2">
        {steps.map((s) => (
          <li key={s.label} className="flex items-center gap-3">
            {s.done ? (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-turquoise text-navy-deep">
                <Check className="size-3.5" aria-hidden />
              </span>
            ) : (
              <Circle className="size-6 shrink-0 text-muted-foreground/50" aria-hidden />
            )}
            <span className={cn("flex-1", s.done && "text-muted-foreground line-through")}>
              <span className="sr-only">{s.done ? "Fait : " : "À faire : "}</span>
              {s.href && !s.done ? (
                <Link href={s.href} className="hover:text-turquoise-strong hover:underline">
                  {s.label}
                </Link>
              ) : (
                s.label
              )}
            </span>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
}
