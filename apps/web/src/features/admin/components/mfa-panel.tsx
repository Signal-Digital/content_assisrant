"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

type State =
  | { step: "loading" }
  | { step: "enroll" }
  | { step: "scan"; factorId: string; qr: string; secret: string }
  | { step: "challenge"; factorId: string }
  | { step: "done" };

const ERR =
  "Code incorrect ou expiré. Vérifiez l'heure de votre téléphone et réessayez.";

/** Double authentification par application (TOTP) : activation, puis code à chaque connexion. */
export function MfaPanel() {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "loading" });
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [{ data: factors }, { data: aal }] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    const verified = factors?.totp.find((f) => f.status === "verified");
    if (aal?.currentLevel === "aal2") setState({ step: "done" });
    else if (verified) setState({ step: "challenge", factorId: verified.id });
    else setState({ step: "enroll" });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture initiale de l'état d'authentification
    void load();
  }, [load]);

  async function enroll() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    // Un facteur commencé puis abandonné bloquerait une nouvelle activation : on le retire.
    const { data: all } = await supabase.auth.mfa.listFactors();
    for (const f of all?.all ?? []) {
      if (f.status !== "verified")
        await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Brio ${Date.now()}`,
    });
    setBusy(false);
    if (error || !data) {
      setError("L'activation n'a pas pu démarrer. Réessayez.");
      return;
    }
    setState({
      step: "scan",
      factorId: data.id,
      qr: data.totp.qr_code,
      secret: data.totp.secret,
    });
  }

  async function verify(factorId: string) {
    if (!/^\d{6}$/.test(code)) {
      setError("Saisissez les 6 chiffres affichés par l'application.");
      return;
    }
    setBusy(true);
    setError(null);
    let { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code });
    // Supabase exige la même adresse IP pour la demande et la vérification du code ;
    // elle peut changer d'une requête à l'autre (VPN, réseau mobile) : on réessaie.
    for (let i = 0; i < 3 && error?.code === "mfa_ip_address_mismatch"; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      ({ error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code }));
    }
    setBusy(false);
    if (error) {
      setError(
        error.code === "mfa_ip_address_mismatch"
          ? "Votre connexion internet a changé d'adresse pendant la vérification (VPN ou réseau mobile). Réessayez."
          : ERR,
      );
      return;
    }
    setCode("");
    setState({ step: "done" });
    router.push("/admin");
    router.refresh();
  }

  const codeField = (factorId: string, label: string) => (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void verify(factorId);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="mfa-code">{label}</Label>
        <Input
          id="mfa-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="w-40 text-center font-mono text-lg tracking-widest"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          aria-invalid={!!error}
          aria-describedby={error ? "mfa-error" : undefined}
        />
      </div>
      <Button type="submit" disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        Valider
      </Button>
    </form>
  );

  return (
    <div className="space-y-4" data-testid="mfa">
      {state.step === "loading" && (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      )}

      {state.step === "enroll" && (
        <div className="space-y-3">
          <p className="text-sm">
            L&apos;administration donne accès aux données de tous les clients :
            une <strong>double authentification</strong> est obligatoire.
            Installez une application d&apos;authentification sur votre
            téléphone (Google Authenticator, Microsoft Authenticator,
            1Password…), puis :
          </p>
          <Button onClick={() => void enroll()} disabled={busy}>
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            Activer la double authentification
          </Button>
        </div>
      )}

      {state.step === "scan" && (
        <div className="space-y-4">
          <p className="text-sm">
            1. Scannez ce QR code avec votre application
            d&apos;authentification.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR code SVG fourni par Supabase */}
          <img
            src={state.qr}
            alt="QR code de la double authentification"
            className="size-44 rounded-lg border bg-white p-2"
          />
          <p className="text-sm text-muted-foreground">
            Impossible de scanner ? Saisissez cette clé dans l&apos;application
            :{" "}
            <code
              className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs break-all"
              data-testid="mfa-secret"
            >
              {state.secret}
            </code>
          </p>
          {codeField(
            state.factorId,
            "2. Code à 6 chiffres affiché par l'application",
          )}
        </div>
      )}

      {state.step === "challenge" && (
        <div className="space-y-3">
          <p className="text-sm">
            Pour accéder à l&apos;administration, confirmez votre identité.
          </p>
          {codeField(state.factorId, "Code à 6 chiffres de votre application")}
        </div>
      )}

      {state.step === "done" && (
        <p className="flex items-center gap-2 text-sm font-medium text-turquoise-strong">
          <ShieldCheck className="size-4" aria-hidden /> Double authentification
          active pour cette session.
        </p>
      )}

      {error && (
        <p
          id="mfa-error"
          role="alert"
          className="text-sm font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
