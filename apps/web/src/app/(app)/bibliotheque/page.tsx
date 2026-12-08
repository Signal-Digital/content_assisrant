import type { Metadata } from "next";
import Link from "next/link";
import { FolderOpen, PenLine, Search } from "lucide-react";
import {
  postStatusLabels,
  socialPlatformLabels,
  socialPlatforms,
  type PostStatus,
  type SocialPlatform,
} from "@content-assistant/shared";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/forms/form-message";
import { NativeSelect } from "@/components/forms/native-select";
import { getPosts } from "@/features/generator/queries";

export const metadata: Metadata = { title: "Bibliothèque" };

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string; reseau?: string; q?: string; supprime?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const posts = await getPosts(user.organization.id, sp);
  const filtered = !!(sp.statut || sp.reseau || sp.q);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bibliothèque"
        description="Toutes vos publications rédigées : brouillons et textes finalisés."
        actions={
          <Button asChild>
            <Link href="/redaction">
              <PenLine aria-hidden /> Nouvelle publication
            </Link>
          </Button>
        }
      />
      {sp.supprime && <FormMessage success="La publication a été supprimée." />}

      <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end" role="search">
        <div className="space-y-1.5">
          <Label htmlFor="q">Rechercher</Label>
          <Input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="Titre ou texte…" maxLength={100} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="statut">Statut</Label>
          <NativeSelect id="statut" name="statut" defaultValue={sp.statut ?? ""}>
            <option value="">Tous</option>
            <option value="draft">{postStatusLabels.draft}</option>
            <option value="final">{postStatusLabels.final}</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reseau">Réseau</Label>
          <NativeSelect id="reseau" name="reseau" defaultValue={sp.reseau ?? ""}>
            <option value="">Tous</option>
            {socialPlatforms.map((p) => (
              <option key={p} value={p}>
                {socialPlatformLabels[p]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          <Search aria-hidden /> Filtrer
        </Button>
      </form>

      {posts.length > 0 ? (
        <ul className="divide-y rounded-xl border bg-card" data-testid="liste-publications">
          {posts.map((p) => (
            <li key={p.id}>
              <Link
                href={`/redaction/${p.id}`}
                className="flex flex-col gap-1 p-4 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.title}</p>
                  {p.hook && <p className="truncate text-sm text-muted-foreground">{p.hook}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Badge variant="outline">{socialPlatformLabels[p.platform as SocialPlatform]}</Badge>
                  <Badge variant={p.status === "final" ? "default" : "secondary"}>{postStatusLabels[p.status as PostStatus]}</Badge>
                  <span>{dateFmt.format(new Date(p.updated_at))}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
          <FolderOpen className="size-8 text-turquoise-strong" aria-hidden />
          <p className="font-medium">{filtered ? "Aucune publication ne correspond à ces filtres" : "Votre bibliothèque est vide"}</p>
          {!filtered && (
            <p className="max-w-md text-sm text-muted-foreground">
              Rédigez votre première publication : elle sera enregistrée ici automatiquement.
            </p>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Les images et vidéos rejoindront la bibliothèque avec les studios photo et vidéo.</p>
    </div>
  );
}
