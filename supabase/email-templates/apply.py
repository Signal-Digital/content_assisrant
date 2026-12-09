#!/usr/bin/env python3
"""
Modèles d'e-mails d'authentification (Supabase Auth) en français, aux couleurs de Brio.
Source unique : ce fichier. Application : python3 supabase/email-templates/apply.py <ref-projet>
(jeton SUPABASE_ACCESS_TOKEN, ou injecté par le proxy).
Prérequis : un SMTP personnalisé (Resend) configuré sur le projet ; sinon Supabase refuse
les modèles sur l'offre gratuite. Le projet de test « brio-tests » garde donc les modèles par défaut.

Les liens utilisent token_hash (et non {{ .ConfirmationURL }}) : ils fonctionnent même
s'ils sont ouverts sur un autre appareil que celui de l'inscription. Ils arrivent sur
/auth/confirm, qui vérifie le jeton puis redirige vers la page indiquée par « next ».
"""
import json, os, sys, urllib.error, urllib.request

NAVY, TURQ, TURQ_DARK = "#0b1f3a", "#19b3a6", "#0b7a70"


def link(kind: str, nxt: str) -> str:
    return "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=" + kind + "&next=" + nxt


def layout(title: str, body: str, button: tuple[str, str] | None = None, footer: str = "") -> str:
    btn = ""
    if button:
        label, href = button
        btn = (
            f'<p style="margin:28px 0"><a href="{href}" style="display:inline-block;background:{TURQ};'
            f'color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px">{label}</a></p>'
            f'<p style="font-size:13px;color:#5b6472">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br>'
            f'<a href="{href}" style="color:{TURQ_DARK};word-break:break-all">{href}</a></p>'
        )
    return (
        '<!doctype html><html lang="fr"><body style="margin:0;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#1f2937">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">'
        f'<tr><td style="background:{NAVY};padding:18px 28px;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:.5px">'
        f'Brio<span style="color:{TURQ}">.</span></td></tr>'
        f'<tr><td style="padding:28px">'
        f'<h1 style="font-size:20px;margin:0 0 16px;color:{NAVY}">{title}</h1>{body}{btn}'
        f'<p style="font-size:13px;color:#5b6472;margin-top:28px">{footer or "Vous n&#39;êtes pas à l&#39;origine de cette demande ? Ignorez simplement cet e-mail : rien ne sera modifié."}</p>'
        '</td></tr>'
        '<tr><td style="padding:16px 28px;border-top:1px solid #e5e7eb;font-size:12px;color:#8a93a3">'
        'Brio — contenus pour vos réseaux sociaux · <a href="https://www.getbrio.fr" style="color:#8a93a3">www.getbrio.fr</a>'
        ' · Une question ? Répondez simplement à cet e-mail.</td></tr>'
        '</table></td></tr></table></body></html>'
    )


P = lambda t: f'<p style="font-size:15px;line-height:1.55;margin:0 0 12px">{t}</p>'
SECURITY = "Si vous n&#39;êtes pas à l&#39;origine de ce changement, écrivez-nous immédiatement en répondant à cet e-mail."

T = {
    "confirmation": (
        "Confirmez votre adresse e-mail",
        layout("Bienvenue sur Brio !",
               P("Merci pour votre inscription. Pour activer votre compte, confirmez votre adresse e-mail :"),
               ("Confirmer mon adresse", link("signup", "/bienvenue")),
               "Vous n&#39;avez pas créé de compte Brio ? Ignorez cet e-mail : aucun compte ne sera activé."),
    ),
    "recovery": (
        "Réinitialisez votre mot de passe Brio",
        layout("Mot de passe oublié",
               P("Vous avez demandé à réinitialiser votre mot de passe. Cliquez sur le bouton pour en choisir un nouveau :")
               + P("Ce lien est valable 1 heure et ne fonctionne qu&#39;une seule fois."),
               ("Choisir un nouveau mot de passe", link("recovery", "/reinitialiser-mot-de-passe"))),
    ),
    "email_change": (
        "Confirmez votre nouvelle adresse e-mail",
        layout("Changement d&#39;adresse e-mail",
               P("Vous avez demandé à remplacer <strong>{{ .Email }}</strong> par <strong>{{ .NewEmail }}</strong> pour votre compte Brio. Confirmez ce changement :"),
               ("Confirmer la nouvelle adresse", link("email_change", "/parametres"))),
    ),
    "magic_link": (
        "Votre lien de connexion à Brio",
        layout("Connexion à Brio",
               P("Cliquez sur le bouton pour vous connecter. Ce lien est valable 1 heure et ne fonctionne qu&#39;une seule fois."),
               ("Me connecter", link("magiclink", "/tableau-de-bord"))),
    ),
    "invite": (
        "Vous êtes invité(e) sur Brio",
        layout("Vous êtes invité(e) sur Brio",
               P("Vous avez été invité(e) à rejoindre Brio. Cliquez sur le bouton pour accepter l&#39;invitation et créer votre accès :"),
               ("Accepter l&#39;invitation", link("invite", "/bienvenue"))),
    ),
    "reauthentication": (
        "Votre code de vérification Brio : {{ .Token }}",
        layout("Votre code de vérification",
               P("Saisissez ce code pour confirmer votre identité :")
               + f'<p style="font-size:28px;font-weight:700;letter-spacing:6px;color:{NAVY};margin:20px 0">{{{{ .Token }}}}</p>'
               + P("Il expire dans 1 heure.")),
    ),
    "email_changed_notification": (
        "Votre adresse e-mail Brio a été modifiée",
        layout("Adresse e-mail modifiée",
               P("L&#39;adresse de votre compte Brio est passée de <strong>{{ .OldEmail }}</strong> à <strong>{{ .Email }}</strong>."),
               footer=SECURITY),
    ),
    "password_changed_notification": (
        "Votre mot de passe Brio a été modifié",
        layout("Mot de passe modifié",
               P("Le mot de passe de votre compte Brio ({{ .Email }}) vient d&#39;être modifié."),
               footer=SECURITY),
    ),
    "mfa_factor_enrolled_notification": (
        "Double authentification activée sur votre compte Brio",
        layout("Double authentification activée",
               P("Une méthode de vérification ({{ .FactorType }}) a été ajoutée à votre compte Brio ({{ .Email }})."),
               footer=SECURITY),
    ),
    "mfa_factor_unenrolled_notification": (
        "Double authentification retirée de votre compte Brio",
        layout("Double authentification retirée",
               P("Une méthode de vérification ({{ .FactorType }}) a été retirée de votre compte Brio ({{ .Email }})."),
               footer=SECURITY),
    ),
    "identity_linked_notification": (
        "Nouvelle méthode de connexion sur votre compte Brio",
        layout("Nouvelle méthode de connexion",
               P("Votre compte {{ .Provider }} a été associé à votre compte Brio ({{ .Email }})."), footer=SECURITY),
    ),
    "identity_unlinked_notification": (
        "Méthode de connexion retirée de votre compte Brio",
        layout("Méthode de connexion retirée",
               P("Votre compte {{ .Provider }} n&#39;est plus associé à votre compte Brio ({{ .Email }})."), footer=SECURITY),
    ),
    "phone_changed_notification": (
        "Votre numéro de téléphone Brio a été modifié",
        layout("Numéro de téléphone modifié",
               P("Le numéro de téléphone de votre compte Brio ({{ .Email }}) a été modifié."), footer=SECURITY),
    ),
}


def main(ref: str, dry: bool) -> None:
    token = os.environ.get("SUPABASE_ACCESS_TOKEN", "proxy-injected")
    url = f"https://api.supabase.com/v1/projects/{ref}/config/auth"
    current = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})))
    body = {}
    for key, (subject, html) in T.items():
        if f"mailer_subjects_{key}" in current:
            body[f"mailer_subjects_{key}"] = subject
            body[f"mailer_templates_{key}_content"] = html
    if dry:
        print(json.dumps(sorted(body), indent=1))
        return
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="PATCH",
                                 headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    try:
        res = json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        sys.exit(f"Refusé par Supabase ({e.code}) : {e.read().decode()[:300]}")
    ok = all(res.get(k) == v for k, v in body.items())
    print(f"{len(body) // 2} modèles appliqués sur {ref} :", "OK" if ok else "ÉCART")


if __name__ == "__main__":
    main(sys.argv[1], "--dry" in sys.argv)
