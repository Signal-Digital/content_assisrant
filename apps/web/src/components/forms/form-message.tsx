import { CircleAlert, CircleCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function FormMessage({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null;
  return error ? (
    <Alert variant="destructive" role="alert">
      <CircleAlert aria-hidden />
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  ) : (
    <Alert role="status" className="border-turquoise/40 bg-turquoise-soft">
      <CircleCheck aria-hidden className="text-turquoise-strong" />
      <AlertDescription className="text-foreground">{success}</AlertDescription>
    </Alert>
  );
}
