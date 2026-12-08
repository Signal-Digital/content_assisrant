import "server-only";
import Stripe from "stripe";
import { serverEnv, requireServerEnv } from "@/lib/env.server";

let client: Stripe | undefined;

/** Paiement en ligne configuré (clé secrète Stripe présente côté serveur). */
export function stripeConfigured(): boolean {
  return !!serverEnv().STRIPE_SECRET_KEY;
}

/** Client Stripe (serveur uniquement). Version d'API figée par le SDK installé. */
export function getStripe(): Stripe {
  client ??= new Stripe(requireServerEnv("STRIPE_SECRET_KEY"), {
    maxNetworkRetries: 2,
    timeout: 20_000,
    appInfo: { name: "Brio", url: "https://www.getbrio.fr" },
  });
  return client;
}

export type { Stripe };
