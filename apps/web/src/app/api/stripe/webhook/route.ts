import { NextResponse } from "next/server";
import Stripe from "stripe";
import { serverEnv } from "@/lib/env.server";
import { logger } from "@/lib/logger";
import { handleStripeEvent } from "@/features/billing/webhook";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Webhooks Stripe. La signature (secret whsec_…) est vérifiée sur le corps brut
 * avant toute lecture ; chaque événement n'est traité qu'une fois (stripe_events).
 */
export async function POST(request: Request) {
  const secret = serverEnv().STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    logger.error("billing.webhook_secret_missing");
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature)
    return NextResponse.json({ error: "missing_signature" }, { status: 400 });

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = await Stripe.webhooks.constructEventAsync(body, signature, secret);
  } catch {
    logger.warn("billing.webhook_bad_signature");
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }

  try {
    const outcome = await handleStripeEvent(event);
    return NextResponse.json({ received: true, outcome });
  } catch (err) {
    logger.error(
      { err, eventId: event.id, type: event.type },
      "billing.webhook_failed",
    );
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
