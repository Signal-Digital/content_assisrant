import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export const APP_NAME = "Content Assistant";

export function BrandLogo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-turquoise text-navy-deep">
        <Sparkles className="size-4" aria-hidden />
      </span>
      {!compact && <span className="truncate">{APP_NAME}</span>}
    </span>
  );
}
