/** Traduit une erreur Supabase Auth en message compréhensible (jamais de détail technique). */
export function authErrorMessage(error: { code?: string; status?: number; message?: string } | null | undefined): string {
  switch (error?.code) {
    case "invalid_credentials":
      return "Adresse e-mail ou mot de passe incorrect.";
    case "email_not_confirmed":
      return "Votre adresse e-mail n'est pas encore confirmée. Cliquez sur le lien reçu par e-mail.";
    case "user_already_exists":
    case "email_exists":
      return "Un compte existe déjà avec cette adresse e-mail. Essayez de vous connecter.";
    case "weak_password":
      return "Mot de passe trop faible : utilisez au moins 8 caractères avec des lettres et des chiffres.";
    case "same_password":
      return "Le nouveau mot de passe doit être différent de l'ancien.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
    case "email_address_invalid":
      return "Cette adresse e-mail n'est pas acceptée.";
    case "email_address_not_authorized":
      return "L'envoi d'e-mails vers cette adresse n'est pas encore activé (environnement de test).";
    case "captcha_failed":
      return "La vérification anti-robot n'a pas abouti. Patientez jusqu'à la coche verte, puis réessayez.";
    case "signup_disabled":
      return "Les inscriptions sont momentanément fermées.";
    case "session_not_found":
    case "session_expired":
      return "Votre session a expiré. Veuillez vous reconnecter.";
    default:
      if (error?.status === 429) return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
      return "Une erreur est survenue. Veuillez réessayer dans quelques instants.";
  }
}
