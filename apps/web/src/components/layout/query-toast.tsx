"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const MESSAGES: Record<string, Record<string, string>> = {
  bienvenue: { "1": "Votre profil est prêt. Bienvenue !" },
  "mot-de-passe": { modifie: "Votre mot de passe a été modifié." },
};

/** Affiche un message de confirmation transmis par l'URL, puis nettoie l'URL. */
export function QueryToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let shown = false;
    for (const [key, values] of Object.entries(MESSAGES)) {
      const v = params.get(key);
      if (v && values[v]) {
        toast.success(values[v]);
        shown = true;
      }
    }
    if (shown) router.replace(pathname, { scroll: false });
  }, [params, router, pathname]);

  return null;
}
