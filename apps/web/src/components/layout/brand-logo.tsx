"use client";

import { useId } from "react";
import { APP_NAME, APP_TAGLINE } from "@/config/brand";
import { cn } from "@/lib/utils";

/** Étincelle à 4 branches centrée en (cx, cy), de demi-taille s. */
function sparkPath(cx: number, cy: number, s: number) {
  const k = s * 0.12;
  return [
    `M${cx} ${cy - s}`,
    `C${cx + k} ${cy - k} ${cx + k} ${cy - k} ${cx + s} ${cy}`,
    `C${cx + k} ${cy + k} ${cx + k} ${cy + k} ${cx} ${cy + s}`,
    `C${cx - k} ${cy + k} ${cx - k} ${cy + k} ${cx - s} ${cy}`,
    `C${cx - k} ${cy - k} ${cx - k} ${cy - k} ${cx} ${cy - s}Z`,
  ].join("");
}

const SQUIRCLE = "M32 0C55 0 64 9 64 32S55 64 32 64 0 55 0 32 9 0 32 0Z";

/** Icône Brio « L'élan » : un cercle en mouvement propulsé par une étincelle. */
export function BrandMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" className={cn("!size-8 shrink-0", className)} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#173a6b" />
          <stop offset="1" stopColor="#0a1c35" />
        </linearGradient>
        <linearGradient id={`${id}tq`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7cefe3" />
          <stop offset=".55" stopColor="#19b3a6" />
          <stop offset="1" stopColor="#0b7a70" />
        </linearGradient>
        <radialGradient id={`${id}glow`} cx=".5" cy=".42" r=".55">
          <stop offset="0" stopColor="#19b3a6" stopOpacity=".35" />
          <stop offset="1" stopColor="#19b3a6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}hl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".22" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={SQUIRCLE} fill={`url(#${id}bg)`} />
      <path d={SQUIRCLE} fill={`url(#${id}glow)`} />
      <path d="M32 .8C54.5.8 63.2 9.5 63.2 32" fill="none" stroke={`url(#${id}hl)`} strokeWidth="1.2" />
      <path
        d="M41.5 16.55A19 19 0 1 1 27.08 14.65"
        fill="none"
        stroke={`url(#${id}tq)`}
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <path d={sparkPath(43, 15.05, 9)} fill="#fff" />
      <circle cx="32" cy="33" r="3" fill="#7cefe3" />
    </svg>
  );
}

/** Petite gemme facettée qui sert de point au « i » du nom. */
function GemDot() {
  const s = 8;
  const w = 1.9;
  const c = 8;
  const P = (x: number, y: number) => `${c + x},${c + y}`;
  const T = P(0, -s), R = P(s, 0), B = P(0, s), L = P(-s, 0);
  const NE = P(w, -w), SE = P(w, w), SW = P(-w, w), NW = P(-w, -w), C = P(0, 0);
  const facets: [string, string, string][] = [
    [T, NE, "#a6f5ec"], [NE, R, "#3fcfc2"], [R, SE, "#19b3a6"], [SE, B, "#0b7a70"],
    [B, SW, "#0e958a"], [SW, L, "#19b3a6"], [L, NW, "#7cefe3"], [NW, T, "#d8fbf7"],
  ];
  return (
    <svg viewBox="0 0 16 16" className="absolute left-1/2 top-[0.14em] !size-[0.28em] -translate-x-1/2" aria-hidden>
      {facets.map(([a, b, fill]) => (
        <polygon key={a + b} points={`${C} ${a} ${b}`} fill={fill} />
      ))}
    </svg>
  );
}

/** Nom « brio » dessiné : le point du i est une gemme turquoise. */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-semibold leading-none tracking-[-0.045em]", className)}>
      <span className="sr-only">{APP_NAME}</span>
      <span aria-hidden>
        br<span className="relative inline-block">ı<GemDot /></span>o
      </span>
    </span>
  );
}

export function BrandLogo({
  className,
  compact = false,
  tagline = false,
}: {
  className?: string;
  compact?: boolean;
  tagline?: boolean;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      {!compact && (
        <span className="flex flex-col gap-1">
          <BrandWordmark className="text-[1.55rem]" />
          {tagline && <span className="text-xs font-normal opacity-70">{APP_TAGLINE}</span>}
        </span>
      )}
    </span>
  );
}
