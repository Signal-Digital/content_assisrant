/** Erreurs de génération, avec un message français affichable. */
export type AiErrorCode =
  | "not_configured"
  | "refused"
  | "truncated"
  | "invalid_output"
  | "rate_limited"
  | "overloaded"
  | "unavailable"
  | "auth"
  | "bad_request";

export const aiErrorMessages: Record<AiErrorCode, string> = {
  not_configured: "Le service de rédaction n'est pas encore configuré. Vos crédits n'ont pas été débités.",
  refused: "Cette demande n'a pas pu être traitée. Reformulez le sujet et réessayez. Vos crédits n'ont pas été débités.",
  truncated: "La réponse a été interrompue. Réessayez. Vos crédits n'ont pas été débités.",
  invalid_output: "La réponse reçue était incomplète. Réessayez. Vos crédits n'ont pas été débités.",
  rate_limited: "Le service est très sollicité. Réessayez dans une minute. Vos crédits n'ont pas été débités.",
  overloaded: "Le service est momentanément surchargé. Réessayez dans quelques instants. Vos crédits n'ont pas été débités.",
  unavailable: "Le service de rédaction est indisponible. Réessayez plus tard. Vos crédits n'ont pas été débités.",
  auth: "Le service de rédaction est mal configuré. Nous avons été prévenus. Vos crédits n'ont pas été débités.",
  bad_request: "La demande n'a pas pu être traitée. Vos crédits n'ont pas été débités.",
};

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
    this.name = "AiError";
  }
  get userMessage() {
    return aiErrorMessages[this.code];
  }
}
