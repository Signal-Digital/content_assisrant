import Link from "next/link";
import { ArrowRight, Check, Clapperboard, ImageIcon, Lightbulb, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/layout/brand-logo";
import { LegalFooterLinks } from "@/components/legal/legal-ui";
import { formatPrice, VAT_NOTE } from "@/features/billing/components/billing-sections";
import { DEMO_EXAMPLE } from "@/features/marketing/demo-example";
import { creditsPerPost, getPublicPricing, type PublicPricing } from "@/features/marketing/queries";
import { LEGAL } from "@/config/legal";
import { cn } from "@/lib/utils";

/** Tarifs relus dans la base toutes les 5 minutes au plus. */
export const revalidate = 300;

const features = [
  { icon: Lightbulb, title: "Des idées sur mesure", text: "Des propositions adaptées à votre activité et à chaque réseau." },
  { icon: PenLine, title: "Des textes prêts à publier", text: "Accroches, descriptions, appels à l'action et hashtags." },
  { icon: ImageIcon, title: "Des visuels soignés", text: "Vos photos recadrées, améliorées et aux couleurs de votre marque." },
  { icon: Clapperboard, title: "Des vidéos verticales", text: "Montage simple, sous-titres automatiques et logo." },
];

const steps = [
  "Vous décrivez votre activité une seule fois : métier, clientèle, ton, couleurs.",
  "Brio vous propose des idées de publications adaptées à chaque réseau.",
  "Vous choisissez une idée : le texte arrive, avec accroche et hashtags.",
  "Vous relisez, copiez et publiez. Photos et vidéos se préparent dans les studios.",
];

const nf = (n: number) => n.toLocaleString("fr-FR");

export default async function HomePage() {
  const pricing = await getPublicPricing();
  const bonus = pricing?.signupBonus ?? 0;

  return (
    <div className="flex min-h-dvh flex-col bg-navy text-white">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-5">
        <BrandLogo />
        <nav aria-label="Sections" className="hidden gap-6 text-sm text-white/75 md:flex">
          <a href="#demo" className="hover:text-white">Démo</a>
          {pricing && pricing.plans.length > 0 && <a href="#tarifs" className="hover:text-white">Tarifs</a>}
          <a href="#questions" className="hover:text-white">Questions</a>
        </nav>
        <div className="flex gap-2">
          <Button asChild variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">
            <Link href="/connexion">Se connecter</Link>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <Link href="/inscription">Créer un compte</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-24 px-6 py-12">
        {/* Accroche */}
        <section className="flex flex-col gap-12">
          <div className="max-w-3xl space-y-6">
            <p className="inline-flex rounded-full bg-white/10 px-3 py-1 text-sm text-turquoise">Instagram · TikTok · LinkedIn</p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Votre contenu marketing, <span className="text-turquoise">créé en quelques minutes</span>.
            </h1>
            <p className="text-lg text-white/75">
              Idées, textes, visuels et vidéos pensés pour votre entreprise, sans compétence technique.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Button asChild size="lg" className="bg-turquoise text-navy-deep hover:bg-turquoise/90">
                <Link href="/inscription">
                  Commencer gratuitement <ArrowRight aria-hidden />
                </Link>
              </Button>
              {bonus > 0 && (
                <p className="text-sm text-white/70" data-testid="bonus-inscription">
                  {nf(bonus)} crédits offerts à l&apos;inscription, sans carte bancaire.
                </p>
              )}
            </div>
          </div>

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <li key={f.title} className="rounded-xl border border-white/10 bg-white/5 p-5">
                <f.icon className="mb-3 size-5 text-turquoise" aria-hidden />
                <p className="font-medium">{f.title}</p>
                <p className="mt-1 text-sm text-white/70">{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Démo */}
        <section id="demo" aria-labelledby="demo-titre" className="scroll-mt-8 space-y-8">
          <div className="max-w-2xl space-y-3">
            <h2 id="demo-titre" className="text-3xl font-semibold tracking-tight">Brio en action</h2>
            <p className="text-white/75">
              Une vraie session filmée sur téléphone, sans trucage : de l&apos;idée au texte prêt à publier en moins d&apos;une
              minute. Seules les attentes ont été coupées au montage.
            </p>
          </div>
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,320px)_1fr]">
            <video
              className="mx-auto w-full max-w-[320px] rounded-2xl border border-white/10 bg-black shadow-2xl"
              src="/demo/brio-demo.mp4"
              poster="/demo/brio-demo.jpg"
              controls
              muted
              playsInline
              preload="none"
              aria-label="Vidéo de démonstration de Brio"
              data-testid="video-demo"
            />
            <div className="space-y-6">
              <ol className="space-y-3">
                {steps.map((s, i) => (
                  <li key={s} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-turquoise text-sm font-semibold text-navy-deep">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-white/85">{s}</span>
                  </li>
                ))}
              </ol>

              <figure className="rounded-xl bg-white p-5 text-navy shadow-xl" data-testid="exemple-publication">
                <figcaption className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-navy px-2 py-0.5 font-medium text-white">{DEMO_EXAMPLE.idea.platform}</span>
                  <span className="rounded-full border px-2 py-0.5">{DEMO_EXAMPLE.idea.format}</span>
                  <span className="text-muted-foreground">Texte rédigé par Brio pendant cette vidéo, sans retouche</span>
                </figcaption>
                <p className="font-semibold">{DEMO_EXAMPLE.hook}</p>
                <div className="mt-3 space-y-3 whitespace-pre-line text-sm text-navy/80">
                  {DEMO_EXAMPLE.body.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                  <p className="text-muted-foreground">…</p>
                </div>
                <p className="mt-3 text-sm text-turquoise-strong">{DEMO_EXAMPLE.hashtags.map((h) => `#${h}`).join(" ")}</p>
              </figure>
            </div>
          </div>
        </section>

        {pricing && pricing.plans.length > 0 && <Pricing pricing={pricing} />}

        <Faq pricing={pricing} />

        <section className="rounded-2xl bg-white/5 p-8 text-center">
          <h2 className="text-2xl font-semibold">Prêt à publier plus souvent ?</h2>
          <p className="mt-2 text-white/75">Créez votre compte en une minute et préparez votre première publication.</p>
          <Button asChild size="lg" className="mt-6 bg-turquoise text-navy-deep hover:bg-turquoise/90">
            <Link href="/inscription">
              Commencer gratuitement <ArrowRight aria-hidden />
            </Link>
          </Button>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-6 py-6 text-sm text-white/60">
        <LegalFooterLinks />
      </footer>
    </div>
  );
}

function Pricing({ pricing }: { pricing: PublicPricing }) {
  const perPost = creditsPerPost(pricing.costs);
  return (
    <section id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-8 space-y-8">
      <div className="max-w-2xl space-y-3">
        <h2 id="tarifs-titre" className="text-3xl font-semibold tracking-tight">Tarifs</h2>
        <p className="text-white/75">
          Sans engagement : vous résiliez quand vous voulez depuis votre espace.
          {pricing.signupBonus > 0 && <> Essayez d&apos;abord avec {nf(pricing.signupBonus)} crédits offerts.</>}
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3" data-testid="tarifs">
        {pricing.plans.map((p) => (
          <li
            key={p.code}
            className={cn(
              "flex flex-col rounded-2xl border p-6",
              p.recommended ? "border-turquoise bg-white/10" : "border-white/10 bg-white/5",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold">{p.name}</h3>
              {p.recommended && (
                <span className="rounded-full bg-turquoise px-2 py-0.5 text-xs font-medium text-navy-deep">Recommandé</span>
              )}
            </div>
            <p className="mt-3">
              <span className="text-4xl font-semibold">{formatPrice(p.priceCents, p.currency)}</span>
              <span className="text-white/70"> / mois</span>
            </p>
            {perPost && (
              <p className="mt-2 text-sm font-medium text-turquoise" data-testid="publications-par-mois">
                ≈ {nf(Math.floor(p.monthlyCredits / perPost.total))} publications complètes par mois*
              </p>
            )}
            {p.description && <p className="mt-2 text-sm text-white/70">{p.description}</p>}
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {p.highlights.map((h) => (
                <li key={h} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-turquoise" aria-hidden />
                  {h}
                </li>
              ))}
            </ul>
            <Button
              asChild
              className={cn("mt-6", p.recommended ? "bg-turquoise text-navy-deep hover:bg-turquoise/90" : "")}
              variant={p.recommended ? "default" : "secondary"}
            >
              <Link href="/inscription">Commencer</Link>
            </Button>
          </li>
        ))}
      </ul>
      <div className="space-y-1 text-xs text-white/60">
        {perPost && (
          <p>
            * Estimation prudente : pour chaque publication, une série de 5 idées ({perPost.ideas} crédits) et la rédaction
            ({perPost.post} crédits). Les créations et retouches d&apos;images par IA consomment des crédits supplémentaires.
          </p>
        )}
        {LEGAL.vatExempt && <p>{VAT_NOTE}</p>}
      </div>
    </section>
  );
}

function Faq({ pricing }: { pricing: PublicPricing | null }) {
  const bonus = pricing?.signupBonus ?? 0;
  const items: { q: string; a: React.ReactNode }[] = [
    {
      q: "Faut-il une carte bancaire pour essayer ?",
      a:
        bonus > 0 ? (
          <>Non. Votre compte reçoit {nf(bonus)} crédits offerts à l&apos;inscription pour tester librement. Vous choisissez une formule seulement si Brio vous convient.</>
        ) : (
          <>Non, l&apos;inscription ne demande qu&apos;une adresse e-mail.</>
        ),
    },
    {
      q: "Qu'est-ce qu'un crédit ?",
      a:
        pricing && pricing.costs.length > 0 ? (
          <>
            Chaque action réalisée par l&apos;intelligence artificielle consomme des crédits, toujours affichés avant de lancer :
            <ul className="mt-2 space-y-1">
              {pricing.costs.map((c) => (
                <li key={c.key} className="flex justify-between gap-4 border-b border-white/10 py-1">
                  <span>{c.label}</span>
                  <span className="shrink-0 font-medium text-turquoise">
                    {c.credits} crédit{c.credits > 1 ? "s" : ""}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2">Le recadrage, les retouches manuelles et le montage vidéo ne consomment aucun crédit.</p>
          </>
        ) : (
          <>Chaque action réalisée par l&apos;intelligence artificielle consomme des crédits, toujours affichés avant de lancer.</>
        ),
    },
    {
      q: "Que se passe-t-il quand mes crédits sont épuisés ?",
      a: <>Les actions d&apos;intelligence artificielle sont suspendues jusqu&apos;à la souscription d&apos;une formule ou au renouvellement mensuel de vos crédits. Vos contenus déjà créés restent accessibles.</>,
    },
    {
      q: "Pourquoi pas ChatGPT ou Canva ?",
      a: (
        <>
          Ce sont d&apos;excellents outils généralistes, mais il faut savoir quoi leur demander et tout réexpliquer à chaque fois.
          Avec Brio, vous décrivez votre entreprise une seule fois (métier, clientèle, ton, couleurs, logo) et chaque idée, texte,
          visuel ou vidéo en tient compte, sans écrire de consigne. Tout est réuni au même endroit, adapté à chaque réseau, et
          pensé pour les commerçants, artisans et indépendants, en français.
        </>
      ),
    },
    {
      q: "Brio publie-t-il à ma place ?",
      a: <>Non : vous gardez la main. Brio prépare le texte, les visuels et les vidéos ; vous relisez, copiez le texte et publiez sur vos réseaux en quelques secondes.</>,
    },
    {
      q: "Puis-je résilier à tout moment ?",
      a: <>Oui, sans engagement, depuis « Abonnement et crédits ». L&apos;abonnement s&apos;arrête à la fin de la période payée.</>,
    },
    {
      q: "Où sont stockées mes données ?",
      a: (
        <>
          Dans l&apos;Union européenne, conformément au RGPD. Vous pouvez exporter ou supprimer vos données à tout moment. Détails dans
          notre <Link href="/confidentialite" className="underline hover:text-white">politique de confidentialité</Link>.
        </>
      ),
    },
  ];
  return (
    <section id="questions" aria-labelledby="questions-titre" className="scroll-mt-8 space-y-6">
      <h2 id="questions-titre" className="text-3xl font-semibold tracking-tight">Questions fréquentes</h2>
      <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/5">
        {items.map((it) => (
          <details key={it.q} className="group p-5">
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              <span className="flex items-center justify-between gap-4">
                {it.q}
                <span className="text-turquoise transition-transform group-open:rotate-45" aria-hidden>
                  +
                </span>
              </span>
            </summary>
            <div className="mt-3 text-sm text-white/75">{it.a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
