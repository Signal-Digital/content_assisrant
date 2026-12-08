import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, V } from "@/components/legal/legal-ui";
import { LEGAL } from "@/config/legal";

export const metadata: Metadata = { title: "Confidentialité et cookies" };

const processors = [
  { name: "Supabase", role: "Comptes, base de données et fichiers", place: "Union européenne (Irlande)" },
  { name: "Vercel", role: "Hébergement du site", place: "États-Unis et Union européenne" },
  { name: "Stripe", role: "Paiement et factures", place: "Union européenne et États-Unis" },
  { name: "Anthropic (Claude)", role: "Rédaction des idées et des textes", place: "États-Unis" },
  { name: "fal.ai", role: "Retouche et création d'images, sous-titres des vidéos", place: "États-Unis" },
];

export default function PrivacyPage() {
  return (
    <LegalPage title="Confidentialité et cookies" updated={LEGAL.effectiveDate ?? undefined}>
      <h2>Responsable du traitement</h2>
      <p>
        <V k="editorName" />, <V k="address" />. Pour toute question ou demande : <V k="contactEmail" />.
      </p>

      <h2>Données traitées et pourquoi</h2>
      <ul>
        <li>
          <strong>Compte</strong> (nom, e-mail, mot de passe chiffré) : vous donner accès au service — exécution du
          contrat.
        </li>
        <li>
          <strong>Entreprise et identité de marque</strong> (activité, cible, ton, couleurs, logo) : personnaliser les
          contenus générés — exécution du contrat.
        </li>
        <li>
          <strong>Contenus</strong> (idées, textes, photos, vidéos, visuels) : les créer, les enregistrer et vous les
          rendre — exécution du contrat.
        </li>
        <li>
          <strong>Abonnement et paiement</strong> : facturer et gérer l&apos;abonnement. Les données de carte sont
          traitées uniquement par Stripe, jamais par Brio — exécution du contrat et obligations comptables.
        </li>
        <li>
          <strong>Sécurité</strong> (journal des actions sensibles, adresse IP rendue illisible par empreinte) : protéger
          les comptes et le service — intérêt légitime.
        </li>
      </ul>
      <p>Brio ne vend aucune donnée, n&apos;affiche aucune publicité et n&apos;utilise aucun outil de mesure d&apos;audience.</p>

      <h2>Intelligence artificielle</h2>
      <ul>
        <li>
          Pour rédiger, Brio envoie à Anthropic votre demande et la fiche de votre entreprise. Pour une retouche ou une
          création d&apos;image, la photo concernée et votre consigne sont envoyées à fal.ai. Pour les sous-titres, seule
          la bande-son de la vidéo est envoyée, jamais l&apos;image.
        </li>
        <li>Ces envois servent uniquement à exécuter votre demande.</li>
        <li>Les photos importées sont ré-encodées dans votre navigateur, ce qui supprime leurs métadonnées (dont la position GPS).</li>
      </ul>

      <h2>Destinataires et sous-traitants</h2>
      <ul>
        {processors.map((p) => (
          <li key={p.name}>
            <strong>{p.name}</strong> — {p.role} — {p.place}
          </li>
        ))}
      </ul>
      <p>
        Les transferts hors de l&apos;Union européenne sont encadrés par les garanties prévues par le RGPD (clauses
        contractuelles types de la Commission européenne ou cadre de protection des données UE–États-Unis).
      </p>

      <h2>Durées de conservation</h2>
      <ul>
        <li>Compte, entreprise et contenus : tant que le compte existe ; effacés dès sa suppression.</li>
        <li>Fichiers mis à la corbeille : effacés définitivement au bout de 30 jours.</li>
        <li>Sauvegardes de sécurité : 30 jours, chiffrées ; une donnée supprimée en disparaît donc sous 30 jours.</li>
        <li>Factures : 10 ans chez Stripe (obligation comptable).</li>
        <li>Registre des demandes d&apos;export et de suppression : sans e-mail en clair, pour prouver leur traitement.</li>
      </ul>

      <h2>Vos droits</h2>
      <ul>
        <li>
          <strong>Accès et portabilité</strong> : « Paramètres → Télécharger mes données » fournit toutes vos données dans
          un fichier lisible.
        </li>
        <li>
          <strong>Rectification</strong> : directement dans « Paramètres » et « Profil entreprise ».
        </li>
        <li>
          <strong>Effacement</strong> : « Paramètres → Supprimer mon compte », immédiat et définitif.
        </li>
        <li>
          <strong>Opposition, limitation</strong> et toute autre demande : écrivez à <V k="contactEmail" /> ; réponse
          sous un mois.
        </li>
        <li>
          Vous pouvez aussi saisir la CNIL (cnil.fr) si vous estimez que vos droits ne sont pas respectés.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        Brio n&apos;utilise que des cookies strictement nécessaires : ceux qui maintiennent votre connexion (session
        sécurisée). Ils ne servent ni à la publicité ni à la mesure d&apos;audience, c&apos;est pourquoi aucun bandeau de
        consentement n&apos;est affiché. La page de paiement, hébergée par Stripe, applique sa propre politique.
      </p>

      <h2>Sécurité</h2>
      <p>
        Connexion chiffrée, fichiers privés accessibles par liens temporaires, cloisonnement strict entre entreprises,
        double authentification obligatoire pour l&apos;équipe Brio. Voir aussi les{" "}
        <Link href="/conditions">conditions générales</Link>.
      </p>
    </LegalPage>
  );
}
