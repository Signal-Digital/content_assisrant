import {
  Building2,
  CalendarDays,
  Clapperboard,
  CreditCard,
  FolderOpen,
  ImageIcon,
  LayoutDashboard,
  Lightbulb,
  PenLine,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
  /** Phase du planning où le module devient fonctionnel. */
  phase: number;
};

export type NavGroup = { label: string; items: NavItem[] };

/** Dernière phase de développement livrée : les modules des phases suivantes sont « Bientôt ». */
export const DELIVERED_PHASE = 8;
export const isAvailable = (item: NavItem) => item.phase <= DELIVERED_PHASE;

export const navigation: NavGroup[] = [
  {
    label: "Créer",
    items: [
      {
        title: "Tableau de bord",
        href: "/tableau-de-bord",
        icon: LayoutDashboard,
        description: "Vos crédits, vos dernières créations et nos recommandations.",
        phase: 4,
      },
      {
        title: "Idées",
        href: "/idees",
        icon: Lightbulb,
        description: "Des idées de publications adaptées à votre entreprise et à chaque réseau.",
        phase: 5,
      },
      {
        title: "Rédaction",
        href: "/redaction",
        icon: PenLine,
        description: "Textes, accroches, appels à l'action et hashtags prêts à publier.",
        phase: 5,
      },
      {
        title: "Calendrier",
        href: "/calendrier",
        icon: CalendarDays,
        description: "Planifiez vos publications dans le mois et suivez votre rythme.",
        phase: 5,
      },
      {
        title: "Studio photo",
        href: "/studio-photo",
        icon: ImageIcon,
        description: "Recadrez, améliorez et personnalisez vos photos aux couleurs de votre marque.",
        phase: 6,
      },
      {
        title: "Studio vidéo",
        href: "/studio-video",
        icon: Clapperboard,
        description: "Assemblez vos vidéos au format vertical, avec sous-titres et logo.",
        phase: 7,
      },
      {
        title: "Bibliothèque",
        href: "/bibliotheque",
        icon: FolderOpen,
        description: "Toutes vos idées, publications, images et vidéos au même endroit.",
        phase: 5,
      },
    ],
  },
  {
    label: "Mon entreprise",
    items: [
      {
        title: "Profil entreprise",
        href: "/entreprise",
        icon: Building2,
        description: "Votre activité, votre clientèle, votre ton et votre identité visuelle.",
        phase: 3,
      },
      {
        title: "Abonnement et crédits",
        href: "/abonnement",
        icon: CreditCard,
        description: "Votre formule, vos crédits disponibles et vos factures.",
        phase: 8,
      },
      {
        title: "Paramètres",
        href: "/parametres",
        icon: Settings,
        description: "Votre compte, la sécurité et vos données personnelles.",
        phase: 3,
      },
    ],
  },
];

export const allNavItems = navigation.flatMap((g) => g.items);

export function findNavItem(href: string): NavItem | undefined {
  return allNavItems.find((item) => item.href === href);
}
