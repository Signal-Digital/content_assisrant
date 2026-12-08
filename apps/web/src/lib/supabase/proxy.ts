import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { publicEnv } from "@/lib/env";
import { isGuestOnlyPath, isProtectedPath } from "@/lib/route-access";

/**
 * Rafraîchit la session Supabase à chaque navigation et applique une première
 * barrière d'accès. Les pages et actions revérifient TOUJOURS l'utilisateur côté serveur.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = publicEnv();

  const supabase = createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Valide le jeton et le rafraîchit si nécessaire.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = !!data?.claims?.sub;
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const target = NextResponse.redirect(new URL(path, request.url));
    // Conserver les cookies de session éventuellement rafraîchis.
    response.cookies.getAll().forEach((c) => target.cookies.set(c));
    return target;
  };

  if (!isAuthenticated && isProtectedPath(pathname)) {
    return redirectTo(`/connexion?next=${encodeURIComponent(pathname + search)}`);
  }
  if (isAuthenticated && isGuestOnlyPath(pathname)) {
    return redirectTo("/tableau-de-bord");
  }
  return response;
}
