import type { BrandContext, IdeasRequest, PlanRequest, PostRequest } from "./prompts";
import { PROMPT_VERSION } from "./prompts";
import { AiError } from "./errors";
import { IDEAS_PER_GENERATION } from "./schemas";
import type { Generated, ModelSettings, TextProvider } from "./provider";
import type { IdeaOutput, PlanItem, PostOutput } from "./schemas";

/**
 * FOURNISSEUR DE TEST — n'appelle aucune IA et renvoie des textes fixes.
 * Utilisé uniquement par les tests automatisés locaux pour vérifier les crédits,
 * le double clic et le remboursement. Interdit en ligne (voir lib/ai côté web).
 * Un sujet contenant « [échec] » simule une panne du fournisseur.
 */
export class FakeProvider implements TextProvider {
  readonly name = "test";

  private usage(settings: ModelSettings) {
    return { model: settings.model, inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheCreationTokens: 0 };
  }

  private async wait() {
    await new Promise((r) => setTimeout(r, 1500));
  }

  async generateIdeas(brand: BrandContext, req: IdeasRequest, settings: ModelSettings): Promise<Generated<IdeaOutput[]>> {
    await this.wait();
    if (req.theme?.includes("[échec]")) throw new AiError("unavailable", "panne simulée");
    const platform = req.platform ?? "instagram";
    const data = Array.from({ length: IDEAS_PER_GENERATION }, (_, i) => ({
      title: `Idée test ${i + 1} pour ${brand.business_name ?? "l'entreprise"}`,
      description: "Texte de test produit sans IA.",
      platform,
      format: "post_image" as const,
      objective: req.objective ?? "visibility",
      hook: `Accroche de test ${i + 1}`,
      creation_tip: "Conseil de test.",
    }));
    return { data, usage: this.usage(settings), promptVersion: PROMPT_VERSION, provider: this.name };
  }

  async generatePost(_brand: BrandContext, req: PostRequest, settings: ModelSettings): Promise<Generated<PostOutput>> {
    await this.wait();
    if (req.subject.includes("[échec]")) throw new AiError("unavailable", "panne simulée");
    return {
      data: {
        title: `Test : ${req.subject.slice(0, 60)}`,
        hooks: ["Accroche test A", "Accroche test B", "Accroche test C"],
        body: "Corps de publication de test, produit sans IA.",
        cta: "Passez nous voir !",
        hashtags: ["test", "brio"],
        image_description: "Une table en bois avec une tasse de café fumante, lumière du matin (description de test).",
      },
      usage: this.usage(settings),
      promptVersion: PROMPT_VERSION,
      provider: this.name,
    };
  }

  async generatePlan(brand: BrandContext, req: PlanRequest, settings: ModelSettings): Promise<Generated<PlanItem[]>> {
    await this.wait();
    if (req.notes?.includes("[échec]")) throw new AiError("unavailable", "panne simulée");
    const step = Math.max(1, Math.floor(req.days.length / req.count));
    const networks = brand.social_networks.length ? brand.social_networks : ["instagram"];
    const data = Array.from({ length: Math.min(req.count, req.days.length) }, (_, i) => ({
      date: req.days[Math.min(i * step, req.days.length - 1)]!.key,
      title: `Plan test ${i + 1}`,
      description: "Idée de test du plan, produite sans IA.",
      platform: networks[i % networks.length] as PlanItem["platform"],
      format: "post_image" as const,
      objective: "visibility" as const,
      hook: `Accroche du plan ${i + 1}`,
      creation_tip: "Conseil de test.",
      occasion: i === 0 && req.occasions[0] ? req.occasions[0].label : "",
    }));
    return { data, usage: this.usage(settings), promptVersion: PROMPT_VERSION, provider: this.name };
  }
}
