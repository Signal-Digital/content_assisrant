"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { niceMax, type DailyPoint } from "../consumption";

/** Couleur des barres : turquoise validé (contraste ≥ 3:1 sur fond blanc, saturation suffisante). */
const BAR_COLOR = "#0f9488";

const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const fmt = (day: string, f: Intl.DateTimeFormat) => f.format(new Date(`${day}T12:00:00Z`));
const creditsLabel = (n: number) => `${n.toLocaleString("fr-FR")} crédit${n > 1 ? "s" : ""}`;

export function ConsumptionChart({ points }: { points: DailyPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const total = points.reduce((s, p) => s + p.credits, 0);

  if (total === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center">
        <span className="flex size-10 items-center justify-center rounded-xl bg-turquoise-soft text-turquoise-strong">
          <BarChart3 className="size-5" aria-hidden />
        </span>
        <p className="font-medium">Aucun crédit utilisé ces 30 derniers jours</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Chaque idée, texte, visuel ou vidéo généré apparaîtra ici, jour par jour.
        </p>
      </div>
    );
  }

  const max = niceMax(Math.max(...points.map((p) => p.credits)));
  const ticks = [max, max / 2, 0];
  const labelIdx = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);

  return (
    <div className="space-y-3">
      <div className="flex gap-2" role="img" aria-label={`Consommation de crédits sur 30 jours : ${creditsLabel(total)} au total. Détail dans le tableau ci-dessous.`}>
        {/* Axe des valeurs */}
        <div className="flex h-40 w-8 flex-col justify-between text-right text-xs tabular-nums text-muted-foreground" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">
              {t.toLocaleString("fr-FR")}
            </span>
          ))}
        </div>

        <div className="relative flex-1" aria-hidden>
          {/* Quadrillage discret */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40">
            {ticks.map((t, i) => (
              <div key={t} className="absolute inset-x-0 h-px bg-border" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
            ))}
          </div>

          <div className="relative flex h-40 items-end gap-0.5" onMouseLeave={() => setActive(null)}>
            {points.map((p, i) => (
              <div
                key={p.day}
                className="relative flex h-full flex-1 items-end justify-center"
                onMouseEnter={() => setActive(i)}
              >
                {p.credits > 0 && (
                  <div
                    className="w-full max-w-6 rounded-t-[4px] transition-opacity"
                    style={{
                      height: `${(p.credits / max) * 100}%`,
                      backgroundColor: BAR_COLOR,
                      opacity: active === null || active === i ? 1 : 0.45,
                    }}
                  />
                )}
                {active === i && (
                  <div
                    className={cn(
                      "pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md",
                      i < points.length / 3 ? "left-0" : i > (points.length * 2) / 3 ? "right-0" : "left-1/2 -translate-x-1/2",
                    )}
                  >
                    <p className="font-medium text-foreground">{creditsLabel(p.credits)}</p>
                    <p className="text-muted-foreground">{fmt(p.day, longDate)}</p>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Dates */}
          <div className="mt-1.5 flex text-xs text-muted-foreground">
            {points.map((p, i) => (
              <span key={p.day} className="flex-1 text-center">
                {labelIdx.has(i) ? <span className="whitespace-nowrap">{fmt(p.day, shortDate)}</span> : null}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Afficher le détail jour par jour</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">Crédits utilisés par jour</caption>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="py-1 font-medium">Jour</th>
              <th scope="col" className="py-1 text-right font-medium">Crédits</th>
            </tr>
          </thead>
          <tbody>
            {points
              .filter((p) => p.credits > 0)
              .reverse()
              .map((p) => (
                <tr key={p.day} className="border-b last:border-0">
                  <td className="py-1 capitalize">{fmt(p.day, longDate)}</td>
                  <td className="py-1 text-right tabular-nums">{p.credits.toLocaleString("fr-FR")}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
