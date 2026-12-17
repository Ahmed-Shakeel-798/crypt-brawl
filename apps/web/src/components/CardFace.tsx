import { HeroEmblem } from '../art/HeroEmblem.js';
import { portraitOf } from '../art/portraits.js';
import { SymbolIcon, type SymbolKind } from '../art/SymbolIcon.js';
import { cardDef, HERO_THEME, heroShortName, symbolParts } from '../lib/cards.js';

interface Props {
  cardId: string;
  size?: 'sm' | 'md';
  selected?: boolean;
  /** Marked for discard (Kindling). */
  marked?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  label?: string;
}

const EMOJI_TO_ICON: Record<string, SymbolKind> = {
  '⚔': 'strike',
  '🛡': 'guard',
  '✚': 'mend',
  '📜': 'draw',
  '⚡': 'surge',
};

/** Rules text with the symbol characters drawn as the same icons as on basic cards. */
export function RulesText({ text }: { text: string }) {
  const parts = text.replace(/\uFE0F/g, '').split(/(⚔|🛡|✚|📜|⚡)/u);
  return (
    <>
      {parts.map((part, i) => {
        const kind = EMOJI_TO_ICON[part];
        return kind ? (
          <SymbolIcon
            key={i}
            kind={kind}
            className={`inline size-[1.1em] align-[-0.2em] ${SYMBOL_COLOR[kind as keyof typeof SYMBOL_COLOR]}`}
          />
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

const SYMBOL_COLOR = {
  strike: 'text-red-300',
  guard: 'text-sky-300',
  mend: 'text-emerald-300',
  draw: 'text-amber-200',
  surge: 'text-yellow-300',
} as const;

/**
 * One card, drawn entirely from card data: name banner, art panel (hero portrait if one
 * exists, otherwise the hero's SVG emblem), and the card's symbols or power text.
 */
export function CardFace({
  cardId,
  size = 'md',
  selected,
  marked,
  disabled,
  onClick,
  label,
}: Props) {
  const card = cardDef(cardId);
  const theme = HERO_THEME[card.heroId];
  const portrait = portraitOf(card.heroId);
  const parts = symbolParts(card);
  const small = size === 'sm';
  const dims = small ? 'w-24 h-32' : 'w-24 h-36 sm:w-32 sm:h-44';
  const lift = selected ? `-translate-y-3 ring-4 ${theme.ring}` : 'ring-1 ring-stone-600/70';

  const body = (
    <>
      <span
        className={`truncate bg-black/40 px-1.5 py-1 text-left font-bold leading-tight ${theme.text} ${
          small ? 'text-[10px]' : 'text-[11px] sm:text-xs'
        }`}
      >
        {card.name}
      </span>

      <span
        className={`relative flex min-h-6 flex-1 items-center justify-center overflow-hidden bg-gradient-to-b ${theme.bg}`}
      >
        {portrait ? (
          <img src={portrait} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <HeroEmblem heroId={card.heroId} className={`h-4/5 max-h-20 opacity-40 ${theme.text}`} />
        )}
        {card.power && (
          <span className={`absolute top-1 right-1 rounded-full bg-black/50 p-0.5 ${theme.text}`}>
            <SymbolIcon kind="power" className="size-3.5" />
          </span>
        )}
      </span>

      {card.power ? (
        <span
          className={`bg-black/50 px-1.5 py-1 text-left leading-snug text-stone-200 ${
            small ? 'text-[8.5px]' : 'text-[9px] sm:text-[10.5px]'
          }`}
        >
          <RulesText text={card.text ?? ''} />
        </span>
      ) : (
        <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 bg-black/50 px-1 py-1.5">
          {parts.map((part, i) => (
            <span
              key={i}
              className={`flex items-center gap-0.5 font-black ${SYMBOL_COLOR[part.kind]} ${small ? 'text-sm' : 'text-base sm:text-lg'}`}
              role="img"
              aria-label={
                part.amount === undefined
                  ? 'Surge'
                  : `${part.kind[0]!.toUpperCase()}${part.kind.slice(1)} ${part.amount}`
              }
            >
              <SymbolIcon
                kind={part.kind}
                className={small ? 'size-3.5' : 'size-4 sm:size-5'}
                decorative
              />
              {part.amount !== undefined && <span aria-hidden>{part.amount}</span>}
            </span>
          ))}
        </span>
      )}

      <span className="bg-black/60 py-0.5 text-center text-[8px] tracking-widest text-stone-400 uppercase">
        {heroShortName(card.heroId)}
      </span>

      {marked && (
        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-red-950/75 text-sm font-bold text-red-200">
          Discard
        </span>
      )}
    </>
  );
  const classes = `relative flex shrink-0 flex-col overflow-hidden rounded-xl bg-stone-900 shadow-lg shadow-black/50 transition-transform ${dims} ${lift}`;

  if (!onClick) return <div className={classes}>{body}</div>;
  return (
    <button
      type="button"
      className={`${classes} hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:cursor-default disabled:opacity-60 disabled:hover:translate-y-0`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected ?? marked ?? false}
      aria-label={label ?? card.name}
    >
      {body}
    </button>
  );
}
