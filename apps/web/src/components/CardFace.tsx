import { cardDef, HERO_THEME, symbolsOf } from '../lib/cards.js';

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

/** One card. Placeholder art: the hero's colours, the card's symbols and text. */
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
  const symbols = symbolsOf(card);
  const dims = size === 'sm' ? 'w-24 h-32 text-[11px]' : 'w-24 h-36 sm:w-32 sm:h-44 text-xs';
  const lift = selected ? '-translate-y-3 ring-4' : 'ring-1 ring-stone-700';
  const body = (
    <>
      <span className={`font-bold leading-tight ${theme.text}`}>{card.name}</span>
      {card.power ? (
        <span className="mt-1 text-[10px] leading-snug text-stone-300 sm:text-[11px]">
          <span className={theme.text}>★ </span>
          {card.text}
        </span>
      ) : (
        <span className="mt-auto flex flex-col gap-0.5 text-base font-semibold text-stone-100 sm:text-lg">
          {symbols.map((symbol, i) => (
            <span key={i}>{symbol}</span>
          ))}
        </span>
      )}
      {marked && (
        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-red-950/70 text-sm font-bold text-red-200">
          Discard
        </span>
      )}
    </>
  );
  const classes = `relative flex shrink-0 flex-col rounded-xl bg-gradient-to-b p-2 text-left shadow-lg transition-transform ${dims} ${theme.bg} ${lift} ${selected ? theme.ring : ''}`;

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
