import type { LucideIcon } from 'lucide-react';
import {
  CalendarClock,
  Calculator,
  ClipboardCheck,
  ShieldCheck,
  FileSearch,
  FileCheck,
  FileStack,
  FileText,
  GanttChartSquare,
  Trees,
  Zap,
  Hourglass,
  Languages,
  Leaf,
  ListChecks,
  Users,
  Video,
  Wallet,
} from 'lucide-react';

export type NavMenuEntry = {
  icon: LucideIcon;
  labelKey: string;
  descKey: string;
  href: string;
  maple?: boolean;
  separator?: boolean;
  // The page is a placeholder: the entry is tagged « Bientôt ». Keep these last.
  comingSoon?: true;
  // A paid AI tool (Crédits Stanzy): tagged « IA », left out of « N outils gratuits ».
  ai?: true;
};

export const TOOL_ENTRIES: ReadonlyArray<NavMenuEntry> = [
  {
    icon: GanttChartSquare,
    labelKey: 'timelineName',
    descKey: 'timelineDesc',
    href: '/outils/timeline',
  },
  {
    icon: Hourglass,
    labelKey: 'itaName',
    descKey: 'itaDesc',
    href: '/outils/compte-a-rebours-ita',
  },
  {
    icon: ListChecks,
    labelKey: 'fswName',
    descKey: 'fswDesc',
    href: '/outils/67-points',
  },
  {
    icon: Languages,
    labelKey: 'nclcName',
    descKey: 'nclcDesc',
    href: '/outils/nclc-clb',
  },
  {
    icon: Calculator,
    labelKey: 'crsName',
    descKey: 'crsDesc',
    href: '/outils/crs',
  },
  {
    icon: Leaf,
    labelKey: 'drawName',
    descKey: 'drawDesc',
    href: '/outils/dernier-tirage',
    maple: true,
  },
  // The 7th: the foot of the menu's first column (`Menu Outils · B3 Retenu`).
  {
    icon: FileText,
    labelKey: 'loeName',
    descKey: 'loeDesc',
    href: '/mon-espace/outils-ia/lettre',
    ai: true,
  },
  {
    icon: CalendarClock,
    labelKey: 'predictionName',
    descKey: 'predictionDesc',
    href: '/outils/prochain-tirage',
  },
  {
    icon: Wallet,
    labelKey: 'budgetName',
    descKey: 'budgetDesc',
    href: '/outils/budget',
  },
  {
    icon: ClipboardCheck,
    labelKey: 'checklistName',
    descKey: 'checklistDesc',
    href: '/outils/checklist',
  },
  {
    icon: FileStack,
    labelKey: 'pdfName',
    descKey: 'pdfDesc',
    href: '/outils/pdf',
  },
  {
    icon: FileSearch,
    labelKey: 'cnpName',
    descKey: 'cnpDesc',
    href: '/outils/cnp',
  },
  // Not built yet: last, tagged « Bientôt ».
  {
    icon: ShieldCheck,
    labelKey: 'cloudsName',
    descKey: 'cloudsDesc',
    href: '/outils/coffre-fort',
    comingSoon: true,
  },
] as const;

export const SERVICE_ENTRIES: ReadonlyArray<NavMenuEntry> = [
  {
    icon: Video,
    labelKey: 'consultationName',
    descKey: 'consultationDesc',
    href: '/services/consultation',
  },
  {
    icon: Users,
    labelKey: 'accompagnementName',
    descKey: 'accompagnementDesc',
    href: '/services/accompagnement',
  },
  {
    icon: FileCheck,
    labelKey: 'verificationName',
    descKey: 'verificationDesc',
    href: '/services/verification',
  },
] as const;

/** The Programmes menu (ADR 0008): « Stanzy Entrée Express » and the community Programmes. */
export const PROGRAMME_ENTRIES: ReadonlyArray<NavMenuEntry> = [
  {
    icon: Zap,
    labelKey: 'expressEntryName',
    descKey: 'expressEntryDesc',
    href: '/entree-express',
  },
  {
    icon: Trees,
    labelKey: 'ruralName',
    descKey: 'ruralDesc',
    href: '/programmes/communautes-rurales',
  },
  {
    icon: Languages,
    labelKey: 'francophoneName',
    descKey: 'francophoneDesc',
    href: '/programmes/communautes-francophones',
  },
] as const;

/** The tools made for Entrée Express, listed on `/entree-express`. Budget, PDF and Coffre-fort serve every Programme. */
export const EXPRESS_ENTRY_TOOL_HREFS: ReadonlyArray<string> = [
  '/outils/crs',
  '/outils/67-points',
  '/outils/nclc-clb',
  '/outils/dernier-tirage',
  '/outils/prochain-tirage',
  '/outils/compte-a-rebours-ita',
  '/outils/timeline',
  '/outils/checklist',
  '/outils/cnp',
];
