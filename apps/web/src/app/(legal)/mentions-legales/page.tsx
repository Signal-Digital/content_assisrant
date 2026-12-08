import type { Metadata } from "next";
import { LegalPage, V } from "@/components/legal/legal-ui";

export const metadata: Metadata = { title: "Mentions légales" };

export default function LegalNoticePage() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur du site</h2>
      <p>
        Le site www.getbrio.fr et le service Brio sont édités par <V k="editorName" />, <V k="legalForm" />.
      </p>
      <ul>
        <li>
          SIRET : <V k="siret" />
        </li>
        <li>
          Adresse : <V k="address" />
        </li>
        <li>
          Contact : <V k="contactEmail" />
        </li>
        <li>TVA non applicable, article 293 B du Code général des impôts.</li>
        <li>
          Responsable de la publication : <V k="publicationDirector" />
        </li>
      </ul>

      <h2>Hébergement</h2>
      <ul>
        <li>
          Site : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis — vercel.com.
        </li>
        <li>
          Base de données et fichiers : Supabase Inc. — supabase.com — serveurs situés dans l&apos;Union européenne (Irlande).
        </li>
      </ul>

      <h2>Propriété intellectuelle</h2>
      <p>
        La marque Brio, le site, son code et ses contenus sont protégés. Les contenus que vous créez avec Brio (textes,
        visuels, vidéos) vous appartiennent : voir les conditions générales.
      </p>

      <h2>Données personnelles</h2>
      <p>
        Voir la page <a href="/confidentialite">Confidentialité et cookies</a>.
      </p>
    </LegalPage>
  );
}
