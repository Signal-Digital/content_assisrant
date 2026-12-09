"use client";

import { useEffect, useRef } from "react";

/**
 * Protection anti-robot Cloudflare Turnstile (gratuite).
 * Le widget ajoute au formulaire un champ caché « cf-turnstile-response » ; l'action serveur
 * le transmet à Supabase Auth, qui vérifie le jeton auprès de Cloudflare.
 * Sans clé de site (NEXT_PUBLIC_TURNSTILE_SITE_KEY), rien n'est affiché.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
export const TURNSTILE_FIELD = "cf-turnstile-response";

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | undefined;
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => {
      loading = undefined;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** @param resetSignal change à chaque réponse du serveur : un jeton ne sert qu'une fois. */
export function Turnstile({ resetSignal }: { resetSignal?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY || !box.current) return;
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !box.current) return;
        widget.current = api.render(box.current, {
          sitekey: SITE_KEY,
          language: "fr",
          theme: "light",
          size: "flexible",
          "response-field-name": TURNSTILE_FIELD,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, []);

  useEffect(() => {
    if (resetSignal !== undefined && widget.current) window.turnstile?.reset(widget.current);
  }, [resetSignal]);

  if (!SITE_KEY) return null;
  return <div ref={box} data-testid="turnstile" className="min-h-[65px]" />;
}
