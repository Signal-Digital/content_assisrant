import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Origines externes autorisées dans le navigateur : Supabase (API, fichiers, temps réel),
// Cloudflare Turnstile (anti-robot) et les pages de paiement Stripe (redirections de formulaires).
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
  : "";
const supabaseWs = supabase.replace(/^http/, "ws");
const turnstile = "https://challenges.cloudflare.com";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' ${isDev ? "'unsafe-eval'" : ""} ${turnstile}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase}`,
  `media-src 'self' blob: ${supabase}`,
  `connect-src 'self' blob: data: ${supabase} ${supabaseWs} ${turnstile}`,
  "font-src 'self' data:",
  `frame-src ${turnstile}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
]
  .map((d) => d.replace(/\s+/g, " ").trim())
  .join("; ");

// En-têtes de sécurité appliqués à toutes les réponses.
const securityHeaders = [
  // Mode observation (rien n'est bloqué) tant que toute la suite de tests n'est pas repassée
  // avec la politique active ; passage en « Content-Security-Policy » ensuite.
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Image Docker autonome pour l'hébergement économique (serveur UE).
  output: "standalone",
  transpilePackages: ["@content-assistant/shared", "@content-assistant/ai"],
  experimental: {
    // Bande-son envoyée pour les sous-titres automatiques (≈ 0,5 Mo par minute, 3 min au plus).
    serverActions: { bodySizeLimit: "3mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
