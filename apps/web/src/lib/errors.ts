/**
 * Erreur applicative : un code stable pour les journaux et un message
 * en français, compréhensible par un utilisateur non technique.
 */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly userMessage: string,
    options?: { cause?: unknown },
  ) {
    super(`${code}: ${userMessage}`, options);
    this.name = "AppError";
  }
}

export const GENERIC_ERROR_MESSAGE =
  "Une erreur inattendue s'est produite. Veuillez réessayer dans quelques instants.";

/** Résultat standard des Server Actions (jamais d'exception renvoyée au navigateur). */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export function toActionError(error: unknown): ActionResult<never> {
  if (error instanceof AppError) {
    return { ok: false, error: { code: error.code, message: error.userMessage } };
  }
  return { ok: false, error: { code: "INTERNAL_ERROR", message: GENERIC_ERROR_MESSAGE } };
}
