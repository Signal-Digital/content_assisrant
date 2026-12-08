import type { Usage } from "./provider";

export type ModelPricing = {
  input_usd_per_mtok: number;
  output_usd_per_mtok: number;
  cache_read_usd_per_mtok: number;
  cache_write_usd_per_mtok: number;
};

/** Coût estimé d'un appel en dollars, à partir des tarifs stockés en base. */
export function estimateCostUsd(usage: Usage, p: ModelPricing | null): number | null {
  if (!p) return null;
  const cost =
    (usage.inputTokens * Number(p.input_usd_per_mtok) +
      usage.outputTokens * Number(p.output_usd_per_mtok) +
      usage.cacheReadTokens * Number(p.cache_read_usd_per_mtok) +
      usage.cacheCreationTokens * Number(p.cache_write_usd_per_mtok)) /
    1_000_000;
  return Math.round(cost * 100000) / 100000;
}
