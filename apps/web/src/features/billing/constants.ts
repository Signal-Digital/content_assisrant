/** Statuts d'un abonnement « vivant » (un seul par entreprise). */
export const LIVE_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "incomplete",
  "paused",
] as const;
