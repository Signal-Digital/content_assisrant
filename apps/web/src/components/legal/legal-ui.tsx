import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { LEGAL, LEGAL_PAGES } from "@/config/legal";

/** Valeur légale, ou repère visible tant qu'elle n'est pas renseignée. */
export function V({ k }: { k: Exclude<keyof typeof LEGAL, "vatExempt"> }) {
  const value = LEGAL[k];
  return value ? (
    <>{value}</>
  ) : (
    <mark className="rounded bg-amber-100 px-1 text-amber-900" data-testid="legal-a-completer">
      [à compléter]
    </mark>
  );
}

export function LegalFooterLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Informations légales" className={className}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {LEGAL_PAGES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="underline-offset-4 hover:underline">
              {p.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="bg-navy px-6 py-4">
        <div className="mx-auto max-w-3xl">
          <Link href="/" aria-label="Accueil Brio">
            <BrandLogo />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {updated && (
          <p className="mt-2 text-sm text-muted-foreground">
            Dernière mise à jour :{" "}
            {new Date(`${updated}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
          </p>
        )}
        <div className="legal mt-8 space-y-6 leading-relaxed [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-foreground/90 [&_ul]:space-y-1">
          {children}
        </div>
      </main>
      <footer className="border-t px-6 py-6 text-sm text-muted-foreground">
        <LegalFooterLinks className="mx-auto max-w-3xl" />
      </footer>
    </div>
  );
}
