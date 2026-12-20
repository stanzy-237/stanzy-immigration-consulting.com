import type { LucideIcon } from 'lucide-react';
import { Languages, Trees, Zap } from 'lucide-react';

/** One Programme as a door: on the home page, on `/programmes` and in the menu. */
export type ProgrammeDoor = { key: 'expressEntry' | 'rural' | 'francophone'; icon: LucideIcon; href: string };

export const PROGRAMME_DOORS: ReadonlyArray<ProgrammeDoor> = [
  { key: 'expressEntry', icon: Zap, href: '/entree-express' },
  { key: 'rural', icon: Trees, href: '/programmes/communautes-rurales' },
  { key: 'francophone', icon: Languages, href: '/programmes/communautes-francophones' },
];
