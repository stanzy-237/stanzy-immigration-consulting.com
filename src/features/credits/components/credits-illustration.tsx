import type { ReactNode } from 'react';

import { LEAF } from '@/features/consultation/components/step-illustrations';

/**
 * « Illu · Crédits » (Paper, Design system · Crédits): a token on a small
 * pile, the leaf on it, two sparks. Same family as the payment illustrations.
 */
export function CreditsIllustration({ className }: { className?: string }): ReactNode {
  return (
    <svg aria-hidden={true} viewBox="0 0 160 160" className={className}>
      <circle cx="80" cy="82" r="70" className="fill-ice-blue" />
      <path d="M14 118C46 146 116 148 150 102" fill="none" className="stroke-rouge" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="62" cy="118" rx="30" ry="9" className="fill-white stroke-navy-deep" strokeWidth="3.5" />
      <ellipse cx="62" cy="108" rx="30" ry="9" className="fill-white stroke-navy-deep" strokeWidth="3.5" />
      <circle cx="88" cy="72" r="38" className="fill-white stroke-navy-deep" strokeWidth="3.5" />
      <circle cx="88" cy="72" r="28" fill="none" className="stroke-fog" strokeWidth="3" strokeDasharray="5 5" />
      <path d={LEAF} transform="translate(70.5 57) scale(1.45)" className="fill-rouge" />
      <path d="M132 22c2 9 5 12 14 14-9 2-12 5-14 14-2-9-5-12-14-14 9-2 12-5 14-14z" className="fill-navy-deep" />
      <path d="M38 34c1.2 5 3 7 8 8-5 1.2-6.8 3-8 8-1.2-5-3-6.8-8-8 5-1 6.8-3 8-8z" className="fill-rouge" />
    </svg>
  );
}
