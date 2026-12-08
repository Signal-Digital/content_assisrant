import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, V } from "@/components/legal/legal-ui";
import { LEGAL } from "@/config/legal";

export const metadata: Metadata = { title: "Conditions générales" };

/**
 * Conditions générales d'utilisation et de vente. Les prix et crédits ne sont pas écrits ici :
 * ils sont lus en base et affichés sur la page des offres, qui fait foi au moment de la souscription.
 */
export default function TermsPage() {
  return (
    <LegalPage title="Conditions générales d'utilisation et de vente" updated={LEGAL.effectiveDate ?? undefined}>
      <p>
        Les présentes conditions régissent l&apos;utilisation du service Brio, édité par <V k="editorName" /> (voir
        les <Link href="/mentions-legales">mentions légales</Link>). Créer un compte vaut acceptation de ces conditions.
      </p>

      <h2>1. Le service</h2>
      <p>
        Brio aide les entreprises à créer du contenu pour les réseaux sociaux : idées, textes, visuels et vidéos, en
        partie générés par intelligence artificielle à partir des informations que vous fournissez. Brio ne publie rien
        à votre place : vous restez seul juge de ce que vous diffusez.
      </p>

      <h2>2. Compte</h2>
      <ul>
        <li>Le service s&apos;adresse aux professionnels (entreprises, indépendants, associations).</li>
        <li>Vous êtes responsable de la confidentialité de votre mot de passe et des actions faites depuis votre compte.</li>
        <li>Les informations fournies doivent être exactes ; un compte créé pour un usage abusif peut être suspendu.</li>
      </ul>

      <h2>3. Crédits</h2>
      <ul>
        <li>
          Chaque action utilisant l&apos;IA consomme un nombre de crédits affiché avant validation, sur la page
          « Abonnement et crédits ». Une action qui échoue ne coûte rien.
        </li>
        <li>Des crédits offerts peuvent être attribués à l&apos;inscription, une seule fois par entreprise.</li>
        <li>
          Les crédits d&apos;un abonnement sont attribués à chaque période payée. Les crédits non utilisés sont reportés
          dans la limite du plafond indiqué pour chaque offre ; l&apos;excédent expire au renouvellement.
        </li>
        <li>Les crédits n&apos;ont pas de valeur monétaire : ils ne sont ni remboursables, ni cessibles.</li>
      </ul>

      <h2>4. Offres, prix et paiement</h2>
      <ul>
        <li>
          Les offres, leurs prix et leurs crédits sont ceux affichés sur la page des offres au moment de la
          souscription.
          {LEGAL.vatExempt && " Les prix sont nets : TVA non applicable, article 293 B du Code général des impôts."}
        </li>
        <li>
          L&apos;abonnement est mensuel, payable d&apos;avance par carte via Stripe, et se renouvelle automatiquement.
          Les factures sont disponibles dans votre espace.
        </li>
        <li>
          Passer à une offre supérieure prend effet immédiatement, au prorata, avec les crédits supplémentaires ; passer à
          une offre inférieure prend effet à la fin de la période en cours.
        </li>
        <li>
          En cas d&apos;échec de paiement, Stripe relance automatiquement ; l&apos;accès peut être limité tant que le
          paiement n&apos;est pas régularisé.
        </li>
        <li>
          Toute modification de prix est annoncée au moins 30 jours à l&apos;avance et ne s&apos;applique qu&apos;au
          renouvellement suivant ; vous pouvez résilier avant.
        </li>
      </ul>

      <h2>5. Résiliation</h2>
      <ul>
        <li>
          Vous pouvez résilier à tout moment depuis « Abonnement et crédits » : l&apos;abonnement s&apos;arrête à la fin de
          la période payée, sans remboursement de la période entamée.
        </li>
        <li>
          Vous pouvez supprimer votre compte à tout moment depuis « Paramètres » : la suppression est immédiate et
          définitive, l&apos;abonnement est arrêté et les crédits restants sont perdus.
        </li>
        <li>
          En cas de manquement grave à ces conditions (fraude, usage illicite, atteinte au service), l&apos;accès peut être
          suspendu, après information sauf urgence.
        </li>
      </ul>

      <h2>6. Contenus et intelligence artificielle</h2>
      <ul>
        <li>
          Les contenus que vous importez (logo, photos, vidéos) et ceux que vous créez avec Brio vous appartiennent.
          Vous nous accordez seulement le droit de les traiter pour vous fournir le service.
        </li>
        <li>
          Vous garantissez disposer des droits sur ce que vous importez (photos de personnes, marques, musiques…).
        </li>
        <li>
          Les textes et images générés par l&apos;IA peuvent contenir des erreurs ou ressembler à des contenus existants :
          relisez-les avant de les publier. Vous êtes responsable de leur diffusion et de leur conformité (publicité,
          droit à l&apos;image, mentions obligatoires).
        </li>
        <li>
          Sont interdits : les contenus illicites, trompeurs, haineux, portant atteinte aux droits d&apos;autrui, ainsi
          que toute tentative de contourner les limites du service.
        </li>
      </ul>

      <h2>7. Disponibilité et responsabilité</h2>
      <ul>
        <li>
          Le service est fourni avec soin mais sans garantie de disponibilité permanente ; des interruptions de
          maintenance peuvent survenir.
        </li>
        <li>
          Pensez à conserver vos contenus importants : un export de vos données est disponible à tout moment dans
          « Paramètres ».
        </li>
        <li>
          La responsabilité de l&apos;éditeur est limitée aux dommages directs et, au total, aux sommes payées au cours
          des 12 derniers mois.
        </li>
      </ul>

      <h2>8. Données personnelles</h2>
      <p>
        Voir la <Link href="/confidentialite">politique de confidentialité</Link>.
      </p>

      <h2>9. Modification des conditions</h2>
      <p>
        Ces conditions peuvent évoluer ; toute modification importante vous est annoncée au moins 30 jours avant son
        entrée en vigueur.
      </p>

      <h2>10. Droit applicable et litiges</h2>
      <p>
        Ces conditions sont soumises au droit français. En cas de difficulté, écrivez-nous d&apos;abord à{" "}
        <V k="contactEmail" /> : nous cherchons toujours une solution amiable. À défaut, les tribunaux compétents sont
        ceux du ressort du siège de l&apos;éditeur.
      </p>
    </LegalPage>
  );
}
