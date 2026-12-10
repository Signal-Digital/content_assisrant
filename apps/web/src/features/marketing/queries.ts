import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";

export type PublicPlan = {
  code: string;
  name: string;
  description: string | null;
  priceCents: number;
  monthlyCredits: number;
  currency: string;
  highlights: string[];
  recommended: boolean;
};

export type PublicPricing = {
  plans: PublicPlan[];
  /** Crédits offerts à l'inscription (réglage de la plateforme). */
  signupBonus: number;
  /** Coût en crédits des principales actions. */
  costs: { key: string; label: string; credits: number }[];
};

/**
 * Tarifs publics de la page d'accueil, lus dans la base (jamais écrits dans le code).
 * Seules les offres publiques et actives, avec un prix, sont exposées.
 * Renvoie null en cas d'erreur : la page s'affiche alors sans la section Tarifs.
 */
export async function getPublicPricing(): Promise<PublicPricing | null> {
  try {
    const db = createAdminClient();
    const [plans, bonus, costs] = await Promise.all([
      db
        .from("plans")
        .select("code, name, description, price_cents, currency, monthly_credits, features")
        .eq("is_public", true)
        .eq("is_active", true)
        .not("price_cents", "is", null)
        .order("sort_order"),
      db.from("platform_settings").select("value").eq("key", "signup_bonus_credits").maybeSingle(),
      db.from("credit_operation_costs").select("operation_key, label, credits").eq("is_active", true).order("credits"),
    ]);
    for (const r of [plans, bonus, costs]) if (r.error) throw r.error;
    return {
      plans: (plans.data ?? []).map((p) => {
        const f = (p.features ?? {}) as { highlights?: unknown; recommended?: unknown };
        return {
          code: p.code,
          name: p.name,
          description: p.description,
          priceCents: p.price_cents!,
          monthlyCredits: p.monthly_credits,
          currency: p.currency,
          highlights: Array.isArray(f.highlights) ? f.highlights.filter((h): h is string => typeof h === "string") : [],
          recommended: f.recommended === true,
        };
      }),
      signupBonus: Number(bonus.data?.value ?? 0) || 0,
      costs: (costs.data ?? []).map((c) => ({ key: c.operation_key, label: c.label, credits: c.credits })),
    };
  } catch (error) {
    logger.error({ err: error }, "marketing.pricing_failed");
    return null;
  }
}

/**
 * Crédits nécessaires pour une publication complète : une série de 5 idées puis la rédaction.
 * Estimation prudente (la série d'idées est comptée en entier pour chaque publication).
 * Null si l'un des deux coûts manque dans la base.
 */
export function creditsPerPost(costs: PublicPricing["costs"]): { ideas: number; post: number; total: number } | null {
  const ideas = costs.find((c) => c.key === "ideas.generate")?.credits;
  const post = costs.find((c) => c.key === "post.generate")?.credits;
  if (!ideas || !post) return null;
  return { ideas, post, total: ideas + post };
}
