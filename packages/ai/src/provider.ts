import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { AiError } from "./errors";
import {
  brandBlock,
  ideasUserPrompt,
  planUserPrompt,
  postUserPrompt,
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  type BrandContext,
  type IdeasRequest,
  type PlanRequest,
  type PostRequest,
} from "./prompts";
import {
  ideasOutputSchema,
  normalizeIdeas,
  normalizePlan,
  normalizePost,
  planOutputSchema,
  postOutputSchema,
  type IdeaOutput,
  type PlanItem,
  type PostOutput,
} from "./schemas";

/** Réglages d'une opération, lus en base (credit_operation_costs.model / model_params). */
export type ModelSettings = {
  model: string;
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens: number;
};

export type Usage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
};

export type Generated<T> = { data: T; usage: Usage; promptVersion: string; provider: string };

export interface TextProvider {
  readonly name: string;
  generateIdeas(brand: BrandContext, req: IdeasRequest, settings: ModelSettings): Promise<Generated<IdeaOutput[]>>;
  generatePost(brand: BrandContext, req: PostRequest, settings: ModelSettings): Promise<Generated<PostOutput>>;
  generatePlan(brand: BrandContext, req: PlanRequest, settings: ModelSettings): Promise<Generated<PlanItem[]>>;
}

/** Fournisseur réel : API Claude d'Anthropic. */
export class AnthropicProvider implements TextProvider {
  readonly name = "anthropic";
  private readonly client: Anthropic;

  constructor(apiKey: string | undefined, client?: Anthropic) {
    if (!client && !apiKey) throw new AiError("not_configured", "ANTHROPIC_API_KEY manquante");
    // Délai de 90 s, 2 nouvelles tentatives automatiques du SDK sur erreurs transitoires.
    this.client = client ?? new Anthropic({ apiKey, timeout: 90_000, maxRetries: 2 });
  }

  private async call<S extends z.ZodType>(
    brand: BrandContext,
    userPrompt: string,
    schema: S,
    settings: ModelSettings,
  ): Promise<{ parsed: z.infer<S>; usage: Usage }> {
    let response;
    try {
      response = await this.client.beta.messages.parse({
        model: settings.model,
        max_tokens: settings.maxTokens,
        // Repli automatique côté serveur si le modèle décline la demande.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [
          { type: "text", text: SYSTEM_PROMPT },
          // La fiche entreprise change rarement : mise en cache pour réduire le coût des entrées.
          { type: "text", text: brandBlock(brand), cache_control: { type: "ephemeral" } },
        ],
        messages: [{ role: "user", content: userPrompt }],
        output_config: { effort: settings.effort, format: betaZodOutputFormat(schema) },
      });
    } catch (error) {
      throw toAiError(error);
    }

    if (response.stop_reason === "refusal") throw new AiError("refused", response.stop_details?.category ?? undefined);
    if (response.stop_reason === "max_tokens") throw new AiError("truncated");
    if (!response.parsed_output) throw new AiError("invalid_output");

    return {
      parsed: response.parsed_output as z.infer<S>,
      usage: {
        model: response.model,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheCreationTokens: response.usage.cache_creation_input_tokens ?? 0,
      },
    };
  }

  async generateIdeas(brand: BrandContext, req: IdeasRequest, settings: ModelSettings) {
    const { parsed, usage } = await this.call(brand, ideasUserPrompt(req, brand.social_networks), ideasOutputSchema, settings);
    const ideas = normalizeIdeas(parsed);
    if (ideas.length === 0) throw new AiError("invalid_output", "aucune idée exploitable");
    return { data: ideas, usage, promptVersion: PROMPT_VERSION, provider: this.name };
  }

  async generatePost(brand: BrandContext, req: PostRequest, settings: ModelSettings) {
    const { parsed, usage } = await this.call(brand, postUserPrompt(req), postOutputSchema, settings);
    const post = normalizePost(parsed);
    if (!post.body || post.hooks.length === 0) throw new AiError("invalid_output", "publication vide");
    return { data: post, usage, promptVersion: PROMPT_VERSION, provider: this.name };
  }

  async generatePlan(brand: BrandContext, req: PlanRequest, settings: ModelSettings) {
    const { parsed, usage } = await this.call(brand, planUserPrompt(req, brand.social_networks), planOutputSchema, settings);
    const items = normalizePlan(parsed, new Set(req.days.map((d) => d.key)), req.count);
    if (items.length === 0) throw new AiError("invalid_output", "plan vide");
    return { data: items, usage, promptVersion: PROMPT_VERSION, provider: this.name };
  }
}

/** Traduit les erreurs du SDK en erreurs métier (du plus précis au plus général). */
export function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError)
    return new AiError("auth", error.message);
  if (error instanceof Anthropic.RateLimitError) return new AiError("rate_limited", error.message);
  if (error instanceof Anthropic.BadRequestError) return new AiError("bad_request", error.message);
  if (error instanceof Anthropic.APIConnectionError) return new AiError("unavailable", error.message);
  if (error instanceof Anthropic.APIError) {
    if (error.status === 529) return new AiError("overloaded", error.message);
    return new AiError("unavailable", `${error.status} ${error.message}`);
  }
  return new AiError("unavailable", error instanceof Error ? error.message : String(error));
}
