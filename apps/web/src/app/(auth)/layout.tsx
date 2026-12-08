import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { LegalFooterLinks } from "@/components/legal/legal-ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-navy p-10 text-white lg:flex">
        <Link href="/" className="w-fit">
          <BrandLogo tagline />
        </Link>
        <div className="max-w-md space-y-4">
          <p className="text-3xl font-semibold leading-tight">
            Votre contenu marketing, <span className="text-turquoise">créé en quelques minutes</span>.
          </p>
          <p className="text-white/70">Idées, textes, visuels et vidéos pour Instagram, TikTok et LinkedIn.</p>
        </div>
        <p className="text-sm text-white/50">Données hébergées dans l&apos;Union européenne.</p>
      </aside>
      <main className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <Link href="/" className="mb-8 lg:hidden">
          <BrandLogo />
        </Link>
        <div className="w-full max-w-sm">{children}</div>
        <LegalFooterLinks className="mt-10 text-xs text-muted-foreground" />
      </main>
    </div>
  );
}
