"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { socialPlatformLabels, type SocialPlatform } from "@content-assistant/shared";
import { FormField, fieldA11y } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { savePostAction, type GeneratorState } from "../actions";
import { composePostText, platformCharLimits } from "../schemas";

export type EditablePost = {
  id: string;
  title: string;
  platform: SocialPlatform;
  hook: string | null;
  hook_options: string[];
  body: string | null;
  cta: string | null;
  hashtags: string[];
  status: string;
};

function SaveButtons() {
  const { pending, data } = useFormStatus();
  const busy = (value: string) => pending && data?.get("status") === value;
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" name="status" value="draft" variant="outline" disabled={pending}>
        {busy("draft") && <Loader2 className="animate-spin" aria-hidden />}
        Enregistrer le brouillon
      </Button>
      <Button type="submit" name="status" value="final" disabled={pending}>
        {busy("final") ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
        Marquer comme finalisée
      </Button>
    </div>
  );
}

export function PostEditor({ post }: { post: EditablePost }) {
  const [state, action] = useActionState<GeneratorState, FormData>(savePostAction, {});
  const [hook, setHook] = useState(post.hook ?? "");
  const [body, setBody] = useState(post.body ?? "");
  const [cta, setCta] = useState(post.cta ?? "");
  const [tags, setTags] = useState(post.hashtags.map((h) => `#${h}`).join(" "));
  const fe = state.fieldErrors ?? {};

  const hashtags = tags
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#+/, ""))
    .filter(Boolean);
  const fullText = composePostText({ hook, body, cta, hashtags });
  const limit = platformCharLimits[post.platform];
  const length = [...fullText].length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullText);
      toast.success("Texte copié. Collez-le dans votre application " + socialPlatformLabels[post.platform] + ".");
    } catch {
      toast.error("La copie a échoué : sélectionnez le texte de l'aperçu et copiez-le manuellement.");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <form action={action} className="space-y-5 lg:col-span-3" data-testid="editeur-publication">
        <input type="hidden" name="id" value={post.id} />
        <FormField id="title" label="Titre (pour vous retrouver)" errors={fe.title}>
          <Input {...fieldA11y("title", fe.title)} defaultValue={post.title} maxLength={200} required />
        </FormField>

        {post.hook_options.length > 1 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Accroches proposées</legend>
            <div className="space-y-2">
              {post.hook_options.map((option, i) => (
                <label
                  key={i}
                  className={cn(
                    "flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition-colors",
                    hook === option ? "border-turquoise bg-turquoise-soft" : "hover:bg-muted/50",
                  )}
                >
                  <input
                    type="radio"
                    name="hook_choice"
                    className="mt-0.5 accent-turquoise-strong"
                    checked={hook === option}
                    onChange={() => setHook(option)}
                  />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <FormField id="hook" label="Accroche (première ligne)" errors={fe.hook}>
          <Textarea {...fieldA11y("hook", fe.hook)} value={hook} onChange={(e) => setHook(e.target.value)} rows={2} maxLength={500} />
        </FormField>
        <FormField id="body" label="Texte" errors={fe.body}>
          <Textarea {...fieldA11y("body", fe.body)} value={body} onChange={(e) => setBody(e.target.value)} rows={10} maxLength={5000} />
        </FormField>
        <FormField id="cta" label="Appel à l'action" errors={fe.cta}>
          <Input {...fieldA11y("cta", fe.cta)} value={cta} onChange={(e) => setCta(e.target.value)} maxLength={300} />
        </FormField>
        <FormField id="hashtags" label="Hashtags" hint="Séparés par des espaces, avec ou sans #." errors={fe.hashtags}>
          <Input {...fieldA11y("hashtags", fe.hashtags, true)} value={tags} onChange={(e) => setTags(e.target.value)} />
        </FormField>

        <FormMessage error={state.error} success={state.success} />
        <SaveButtons />
      </form>

      <aside className="space-y-3 lg:col-span-2" aria-labelledby="apercu-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="apercu-title" className="font-semibold">
            Aperçu {socialPlatformLabels[post.platform]}
          </h2>
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            <Copy aria-hidden /> Copier le texte
          </Button>
        </div>
        <div
          data-testid="apercu"
          className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-xl border bg-card p-4 text-sm leading-relaxed"
        >
          {fullText || <span className="text-muted-foreground">Le texte apparaîtra ici.</span>}
        </div>
        <p className={cn("text-xs", length > limit ? "font-medium text-destructive" : "text-muted-foreground")} data-testid="compteur">
          {length.toLocaleString("fr-FR")} / {limit.toLocaleString("fr-FR")} caractères
          {length > limit && " — trop long pour ce réseau"}
        </p>
      </aside>
    </div>
  );
}
