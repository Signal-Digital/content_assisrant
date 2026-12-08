import Link from "next/link";
import { ArrowRight, Clapperboard, ImageIcon, Lightbulb, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/layout/brand-logo";
import { LegalFooterLinks } from "@/components/legal/legal-ui";

const features = [
  { icon: Lightbulb, title: "Des idées sur mesure", text: "Des propositions adaptées à votre activité et à chaque réseau." },
  { icon: PenLine, title: "Des textes prêts à publier", text: "Accroches, descriptions, appels à l'action et hashtags." },
  { icon: ImageIcon, title: "Des visuels soignés", text: "Vos photos recadrées, améliorées et aux couleurs de votre marque." },
  { icon: Clapperboard, title: "Des vidéos verticales", text: "Montage simple, sous-titres automatiques et logo." },
];

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-navy text-white">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <BrandLogo />
        <div className="flex gap-2">
          <Button asChild variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">
            <Link href="/connexion">Se connecter</Link>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <Link href="/inscription">Créer un compte</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-12 px-6 py-12">
        <div className="max-w-3xl space-y-6">
          <p className="inline-flex rounded-full bg-white/10 px-3 py-1 text-sm text-turquoise">
            Instagram · TikTok · LinkedIn
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Votre contenu marketing, <span className="text-turquoise">créé en quelques minutes</span>.
          </h1>
          <p className="text-lg text-white/75">
            Idées, textes, visuels et vidéos pensés pour votre entreprise, sans compétence technique.
          </p>
          <Button asChild size="lg" className="bg-turquoise text-navy-deep hover:bg-turquoise/90">
            <Link href="/inscription">
              Commencer gratuitement <ArrowRight aria-hidden />
            </Link>
          </Button>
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
      </main>

      <footer className="mx-auto w-full max-w-6xl px-6 py-6 text-sm text-white/60">
        <LegalFooterLinks />
      </footer>
    </div>
  );
}
