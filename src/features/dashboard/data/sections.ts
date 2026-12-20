import { CalendarCheck, Coins, ClipboardList, FileCheck2, FileSignature, FileStack, Flag, FolderKanban, Inbox, ScrollText, LayoutDashboard, Newspaper, ReceiptText, TicketPercent, Users, Video, Wallet, type LucideIcon } from 'lucide-react';

/**
 * The Tableau de bord's sections, in sidebar order. A new section (Leads,
 * Clients, Contenus, …) is one more entry here plus its routes: the shell
 * reads this list and nothing else.
 */
export type DashboardSection = {
  /** Its label is `Dashboard.nav.<key>`. */
  key: 'overview' | 'demandes' | 'dossiers' | 'services-en-cours' | 'reunions' | 'comptes' | 'factures' | 'finances' | 'outils-pdf' | 'signatures' | 'contrats' | 'services' | 'codes-promo' | 'credits' | 'consultations' | 'blog' | 'signalements';
  /** Its address on the dashboard's subdomain. */
  href: string;
  /** The first route segment below the dashboard it owns; null for the Aperçu. */
  segment: string | null;
  icon: LucideIcon;
  /** The sidebar group it sits in; its label is `Dashboard.nav.groups.<group>`. */
  group: DashboardGroup;
};

/** The sidebar's groups, in order. */
export const DASHBOARD_GROUPS = ['general', 'clients', 'billing', 'tools', 'content'] as const;
export type DashboardGroup = (typeof DASHBOARD_GROUPS)[number];

export const DASHBOARD_SECTIONS: readonly DashboardSection[] = [
  { key: 'overview', href: '/', segment: null, icon: LayoutDashboard, group: 'general' },
  // « Signaler un problème » reports, to triage (#160).
  { key: 'signalements', href: '/signalements', segment: 'signalements', icon: Flag, group: 'general' },
  { key: 'demandes', href: '/demandes', segment: 'demandes', icon: Inbox, group: 'clients' },
  { key: 'dossiers', href: '/dossiers', segment: 'dossiers', icon: FolderKanban, group: 'clients' },
  // The Services documentaires under way for Clients; the catalogue stays under Facturation.
  { key: 'services-en-cours', href: '/services-en-cours', segment: 'services-en-cours', icon: ClipboardList, group: 'clients' },
  { key: 'reunions', href: '/reunions', segment: 'reunions', icon: Video, group: 'clients' },
  // Booked and paid online (#15); each has its Réunion.
  { key: 'consultations', href: '/consultations', segment: 'consultations', icon: CalendarCheck, group: 'clients' },
  { key: 'comptes', href: '/comptes', segment: 'comptes', icon: Users, group: 'clients' },
  { key: 'contrats', href: '/contrats', segment: 'contrats', icon: ScrollText, group: 'clients' },
  { key: 'signatures', href: '/signatures', segment: 'signatures', icon: FileSignature, group: 'clients' },
  { key: 'services', href: '/services', segment: 'services', icon: FileCheck2, group: 'billing' },
  // The Consultation's Codes promo (#15): applied at checkout only.
  { key: 'codes-promo', href: '/codes-promo', segment: 'codes-promo', icon: TicketPercent, group: 'billing' },
  // The Outils IA's Crédits Stanzy (#195): costs per action, packs, welcome gift.
  { key: 'credits', href: '/credits', segment: 'credits', icon: Coins, group: 'billing' },
  { key: 'factures', href: '/factures', segment: 'factures', icon: ReceiptText, group: 'billing' },
  { key: 'finances', href: '/finances', segment: 'finances', icon: Wallet, group: 'billing' },
  { key: 'outils-pdf', href: '/outils-pdf', segment: 'outils-pdf', icon: FileStack, group: 'tools' },
  { key: 'blog', href: '/blog', segment: 'blog', icon: Newspaper, group: 'content' },
];

/** `segments` are the route segments below the dashboard's layout (`['blog', 'post_7']`). */
export const isSectionActive = (section: DashboardSection, segments: string[]): boolean =>
  (segments[0] ?? null) === section.segment;
