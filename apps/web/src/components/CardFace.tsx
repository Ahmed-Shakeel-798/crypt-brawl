import { HeroEmblem } from '../art/HeroEmblem.js';
import { heroArtOf } from '../art/hero-art.js';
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

/** The card's symbols (icon + number) or its power text. */
function Effects({ cardId, small }: { cardId: string; small: boolean }) {
  const card = cardDef(cardId);
  if (card.power) {
    // A few powers have long rules text: set it tighter so it fits phone-sized cards.
    const long = (card.text?.length ?? 0) > 95;
    const size = small
      ? 'text-[8px] leading-tight'
      : long
        ? 'text-[8px] leading-tight sm:text-[10px] sm:leading-snug'
        : 'text-[9px] leading-snug sm:text-[10.5px]';
    return (
      <span className={`px-1.5 text-left text-stone-100 ${size}`}>
        <RulesText text={card.text ?? ''} />
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-1">
      {symbolParts(card).map((part, i) => (
        <span
          key={i}
          className={`flex items-center gap-0.5 font-black drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] ${SYMBOL_COLOR[part.kind]} ${small ? 'text-sm' : 'text-base sm:text-lg'}`}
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
  );
}

/** Bottom line of every card: hero name, and the game's name in the corner. */
function Footer({ cardId }: { cardId: string }) {
  const card = cardDef(cardId);
  return (
    <span className="flex items-center justify-between px-1.5 pb-0.5 text-[7px] tracking-wider uppercase">
      <span className="text-stone-400">{heroShortName(card.heroId)}</span>
      <span className="font-black text-stone-300/80">Crypt Brawl</span>
    </span>
  );
}

/**
 * One card, drawn entirely from card data. With hero artwork (see art/hero-art.ts) the
 * image fills the card and everything else sits on top; without it, the card shows the
 * hero's SVG emblem in an art panel.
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
  const art = heroArtOf(card.heroId);
  const small = size === 'sm';
  const dims = small ? 'w-24 h-32' : 'w-24 h-36 sm:w-32 sm:h-44';
  const lift = selected ? `-translate-y-3 ring-4 ${theme.ring}` : 'ring-1 ring-stone-600/70';
  const nameClass = `truncate px-1.5 py-1 text-left font-bold leading-tight ${theme.text} ${small ? 'text-[10px]' : 'text-[11px] sm:text-xs'}`;
  const star = card.power && (
    <span className={`flex rounded-full bg-black/60 p-0.5 ${theme.text}`}>
      <SymbolIcon kind="power" className="size-3.5" />
    </span>
  );

  const body = art ? (
    <>
      <img
        src={art}
        alt=""
        className="absolute inset-0 size-full object-cover object-top"
        draggable={false}
      />
      <span className="relative flex shrink-0 items-start justify-between bg-gradient-to-b from-black/85 via-black/50 to-transparent pb-3">
        <span className={`${nameClass} drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]`}>{card.name}</span>
        {star && <span className="flex pt-1 pr-1">{star}</span>}
      </span>
      {/* The picture shows through here; long rules text takes space from it, never the reverse. */}
      <span className="relative min-h-0 flex-1" />
      <span
        className={`relative flex shrink-0 flex-col gap-1 bg-gradient-to-t from-black via-black/85 to-transparent ${card.power ? 'pt-2 sm:pt-4' : 'pt-6'}`}
      >
        <Effects cardId={cardId} small={small} />
        <Footer cardId={cardId} />
      </span>
    </>
  ) : (
    <>
      <span className={`bg-black/40 ${nameClass}`}>{card.name}</span>
      <span
        className={`relative flex min-h-6 flex-1 items-center justify-center overflow-hidden bg-gradient-to-b ${theme.bg}`}
      >
        <HeroEmblem heroId={card.heroId} className={`h-4/5 max-h-20 opacity-40 ${theme.text}`} />
        {star && <span className="absolute top-1 right-1">{star}</span>}
      </span>
      <span className="flex flex-col gap-1 bg-black/50 pt-1">
        <Effects cardId={cardId} small={small} />
        <Footer cardId={cardId} />
      </span>
    </>
  );

  const content = (
    <>
      {body}
      {marked && (
        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-red-950/75 text-sm font-bold text-red-200">
          Discard
        </span>
      )}
    </>
  );
  const classes = `relative flex shrink-0 flex-col overflow-hidden rounded-xl bg-stone-900 shadow-lg shadow-black/50 transition-transform ${dims} ${lift}`;

  if (!onClick) return <div className={classes}>{content}</div>;
  return (
    <button
      type="button"
      className={`${classes} hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:cursor-default disabled:opacity-60 disabled:hover:translate-y-0`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected ?? marked ?? false}
      aria-label={label ?? card.name}
    >
      {content}
    </button>
  );
}
