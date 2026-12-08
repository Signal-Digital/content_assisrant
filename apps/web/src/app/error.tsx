"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalSegmentError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Les détails techniques restent dans la console / le suivi d'erreurs, jamais affichés.
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Oups, un problème est survenu</h1>
      <p className="max-w-md text-muted-foreground">
        Une erreur inattendue s&apos;est produite. Vous pouvez réessayer ; si le problème persiste, contactez le
        support.
      </p>
      {error.digest && <p className="text-xs text-muted-foreground">Référence : {error.digest}</p>}
      <Button onClick={reset}>Réessayer</Button>
    </main>
  );
}
