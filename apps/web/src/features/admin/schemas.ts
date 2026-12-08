import { z } from "zod";

const checkbox = z.preprocess(
  (v) => v === "on" || v === "true" || v === true,
  z.boolean(),
);
const optionalInt = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  z.coerce.number().int().min(0).max(10_000_000).nullable(),
);

/** Formulaire d'offre (prix en euros saisis, stockés en centimes). */
export const planFormSchema = z
  .object({
    id: z.preprocess((v) => (v ? v : undefined), z.uuid().optional()),
    code: z
      .string()
      .trim()
      .regex(
        /^[a-z0-9_-]{2,40}$/,
        "Code : minuscules, chiffres, - ou _ (2 à 40 caractères).",
      ),
    name: z.string().trim().min(1, "Nom obligatoire.").max(80),
    description: z
      .string()
      .trim()
      .max(1000)
      .transform((s) => s || null),
    price_eur: z.preprocess(
      (v) =>
        v === "" || v === null || v === undefined
          ? null
          : String(v).replace(",", "."),
      z.coerce.number().min(0, "Prix invalide.").max(100_000).nullable(),
    ),
    monthly_credits: z.coerce
      .number()
      .int("Nombre entier de crédits.")
      .min(0)
      .max(1_000_000),
    credit_rollover: z.enum(["reset", "accumulate", "capped"]),
    rollover_cap: optionalInt,
    highlights: z
      .string()
      .max(2000)
      .transform((s) =>
        s
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 8),
      ),
    recommended: checkbox,
    is_public: checkbox,
    is_active: checkbox,
    sort_order: z.coerce.number().int().min(0).max(10_000),
  })
  .refine(
    (p) =>
      p.credit_rollover !== "capped" ||
      (p.rollover_cap !== null && p.rollover_cap >= p.monthly_credits),
    {
      message:
        "Avec un report plafonné, le plafond doit être au moins égal aux crédits du mois.",
    },
  )
  .refine((p) => !p.is_public || (p.price_eur !== null && p.price_eur > 0), {
    message: "Une offre affichée aux clients doit avoir un prix.",
  })
  .transform(({ price_eur, ...p }) => ({
    ...p,
    price_cents: price_eur === null ? null : Math.round(price_eur * 100),
    rollover_cap: p.credit_rollover === "capped" ? p.rollover_cap : null,
  }));

export const operationCostSchema = z.object({
  operation_key: z.string().regex(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/),
  label: z.string().trim().min(1, "Libellé obligatoire.").max(120),
  credits: z.coerce
    .number()
    .int("Nombre entier de crédits.")
    .min(0)
    .max(10_000),
  is_active: checkbox,
});

/** Réglages modifiables (liste fermée). */
export const SETTINGS = {
  signup_bonus_credits: {
    label: "Crédits offerts à l'inscription",
    help: "Ajoutés une seule fois à chaque nouvelle entreprise. 0 pour désactiver.",
    schema: z.coerce.number().int("Nombre entier.").min(0).max(1000),
  },
  usd_to_eur_rate: {
    label: "Taux dollar → euro (estimation de la marge)",
    help: "Les fournisseurs d'IA facturent en dollars. Valeur indicative, à ajuster de temps en temps.",
    schema: z.preprocess(
      (v) => String(v ?? "").replace(",", "."),
      z.coerce.number().min(0.1).max(5),
    ),
  },
} as const;
