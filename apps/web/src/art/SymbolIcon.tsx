import type { ReactNode } from 'react';

export type SymbolKind = 'strike' | 'guard' | 'mend' | 'draw' | 'surge' | 'power';

/** The card symbols as icons (24×24, current text colour). Replaces ⚔ 🛡 ✚ 📜 ⚡ ★ emoji. */
const ICONS: Record<SymbolKind, { label: string; art: ReactNode }> = {
  strike: {
    label: 'Strike',
    art: (
      <g stroke="currentColor" strokeLinecap="round" fill="none">
        <path d="M20.5 3.5 9.5 14.5" strokeWidth="3.4" />
        <path d="M5.5 11.5l7 7" strokeWidth="2.8" />
        <path d="M8 16l-4.5 4.5" strokeWidth="3.6" />
      </g>
    ),
  },
  guard: {
    label: 'Guard',
    art: <path d="M12 2l8 3v6c0 5.5-3.5 9.5-8 11-4.5-1.5-8-5.5-8-11V5Z" fill="currentColor" />,
  },
  mend: {
    label: 'Mend',
    art: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" fill="currentColor" />,
  },
  draw: {
    label: 'Draw',
    art: (
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <rect x="4" y="3" width="12" height="16" rx="2" />
        <path d="M8 22h10a2 2 0 0 0 2-2V7" />
      </g>
    ),
  },
  surge: {
    label: 'Surge',
    art: <path d="M13 2 4 14h7l-1 8 10-13h-7Z" fill="currentColor" />,
  },
  power: {
    label: 'Power',
    art: (
      <path
        d="m12 2 2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6Z"
        fill="currentColor"
      />
    ),
  },
};

/** `decorative`: the surrounding element already carries the label, so hide the icon. */
export function SymbolIcon({
  kind,
  className = 'size-4',
  decorative = false,
}: {
  kind: SymbolKind;
  className?: string;
  decorative?: boolean;
}) {
  const { label, art } = ICONS[kind];
  const a11y = decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label };
  return (
    <svg viewBox="0 0 24 24" className={className} {...a11y}>
      {art}
    </svg>
  );
}
