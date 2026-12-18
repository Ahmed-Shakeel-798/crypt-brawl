import { cardType, rulesText } from '@crypt-brawl/game-data';
import { heroArtOf } from '../art/hero-art.js';
import { HeroEmblem } from '../art/HeroEmblem.js';
import { SymbolIcon, type SymbolKind } from '../art/SymbolIcon.js';
import { useLongPress } from '../hooks/useLongPress.js';
import { cardDef, heroName, heroShortName, symbolParts } from '../lib/cards.js';
import { useStore } from '../store.js';
import './card.css';

const EMOJI_TO_ICON: Record<string, SymbolKind> = {
  '⚔': 'strike',
  '🛡': 'guard',
  '✚': 'mend',
  '📜': 'draw',
  '⚡': 'surge',
};

/** Text with the symbol characters (⚔ 🛡 ✚ 📜 ⚡) drawn as icons. */
export function RulesText({
  text,
  iconClass = 'inline size-[1.1em] align-[-0.2em]',
}: {
  text: string;
  iconClass?: string;
}) {
  const parts = text.replace(/\uFE0F/g, '').split(/(⚔|🛡|✚|📜|⚡)/u);
  return (
    <>
      {parts.map((part, i) => {
        const kind = EMOJI_TO_ICON[part];
        return kind ? (
          <SymbolIcon key={i} kind={kind} className={iconClass} />
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

const SIZES = {
  /** Small: discard-pile picks. */
  sm: 'w-24',
  /** Your hand. */
  md: 'w-24 sm:w-32',
  /** Gallery: large enough to read. */
  lg: 'w-56',
  /** Width set by `className` (zoom, battlefield). */
  fill: '',
} as const;

interface Props {
  cardId: string;
  size?: keyof typeof SIZES;
  className?: string;
  selected?: boolean;
  /** Marked for discard (Kindling). */
  marked?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  label?: string;
  /** Press and hold (or right-click) opens the card full size. Default true. */
  zoomable?: boolean;
}

/**
 * One card, drawn entirely from card data: name plate with the hero's crest, the hero's
 * artwork, a type line, and a text box with symbol badges and rules text. The layout and
 * per-hero frames are in card.css; small cards (in your hand) show only the badges.
 */
export function CardFace({
  cardId,
  size = 'md',
  className = '',
  selected,
  marked,
  disabled,
  onClick,
  label,
  zoomable = true,
}: Props) {
  const card = cardDef(cardId);
  const art = heroArtOf(card.heroId);
  const zoomCard = useStore((s) => s.zoomCard);
  const press = useLongPress(() => zoomCard(cardId));
  const badges: Array<{ kind: SymbolKind; amount?: number }> = card.power
    ? [{ kind: 'power' }]
    : symbolParts(card);
  const withNumbers = badges.filter((b) => b.amount !== undefined).length;

  const body = (
    <span className="cb-edge block">
      <span className="cb-frame">
        <span className="cb-plate">
          <span className="cb-name">{card.name}</span>
          <span className="cb-crest" aria-hidden>
            <HeroEmblem heroId={card.heroId} />
          </span>
        </span>
        <span className="cb-art block">
          {art ? (
            <img src={art} alt="" draggable={false} />
          ) : (
            <span className="cb-art-fallback">
              <HeroEmblem heroId={card.heroId} />
            </span>
          )}
        </span>
        <span className="cb-plate cb-type">
          <span>
            {cardType(card)} <small>· {heroShortName(card.heroId)}</small>
          </span>
        </span>
        <span className="cb-text block">
          <span className="cb-badges">
            {badges.map((badge, i) => (
              <span
                key={i}
                className="cb-badge"
                data-kind={badge.kind}
                role="img"
                aria-label={
                  badge.amount === undefined
                    ? badge.kind === 'power'
                      ? 'Power'
                      : 'Surge'
                    : `${badge.kind[0]!.toUpperCase()}${badge.kind.slice(1)} ${badge.amount}`
                }
              >
                <SymbolIcon kind={badge.kind} decorative />
                {badge.amount !== undefined && <span aria-hidden>{badge.amount}</span>}
              </span>
            ))}
          </span>
          <span
            className="cb-badge-space"
            style={{ width: `${badges.length * 14.2 + withNumbers * 5}cqw` }}
            aria-hidden
          />
          <span className="cb-rule block">
            <RulesText text={rulesText(card)} iconClass="cb-inline" />
          </span>
        </span>
        <span className="cb-footer">
          <span>Crypt Brawl</span>
          <span>{heroName(card.heroId)}</span>
        </span>
      </span>
      {marked && <span className="cb-overlay">Discard</span>}
    </span>
  );

  const classes = `cb-card ${SIZES[size]} ${selected ? '-translate-y-3' : ''} ${className}`;
  const data = { 'data-hero': card.heroId, ...(selected ? { 'data-selected': '' } : {}) };
  const zoomHandlers = zoomable ? press.handlers : {};

  if (!onClick) {
    return (
      <div
        className={classes}
        {...data}
        {...zoomHandlers}
        aria-label={label ?? card.name}
        role="group"
      >
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`${classes} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        disabled ? 'cursor-default opacity-60' : 'cursor-pointer hover:-translate-y-1'
      }`}
      {...data}
      {...zoomHandlers}
      onClick={() => {
        if (zoomable && press.consumeClick()) return; // the end of a press-and-hold
        if (!disabled) onClick();
      }}
      // Not the HTML disabled attribute: disabled buttons get no presses, and a card you
      // can't play right now can still be held to read it.
      aria-disabled={disabled || undefined}
      aria-pressed={selected ?? marked ?? false}
      aria-label={label ?? card.name}
    >
      {body}
    </button>
  );
}
