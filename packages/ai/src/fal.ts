import { AiError } from "./errors";

/** Appel synchrone à fal.ai, avec traduction des erreurs HTTP en erreurs affichables. */
export async function falPost<T>(
  fetchImpl: typeof fetch,
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  timeoutMs = 120_000,
): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(`https://fal.run/${model}`, {
      method: "POST",
      headers: { Authorization: `Key ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new AiError("unavailable", e instanceof Error ? e.message : String(e));
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 500);
    if (res.status === 401 || res.status === 403) throw new AiError("auth", detail);
    if (res.status === 429) throw new AiError("rate_limited", detail);
    if (res.status === 422 || res.status === 400) {
      // Refus de contenu par le modèle (sécurité) ou paramètre rejeté.
      throw new AiError(/content|safety|nsfw|policy/i.test(detail) ? "refused" : "bad_request", detail);
    }
    if (res.status >= 500) throw new AiError("overloaded", `${res.status} ${detail}`);
    throw new AiError("unavailable", `${res.status} ${detail}`);
  }
  return (await res.json()) as T;
}
