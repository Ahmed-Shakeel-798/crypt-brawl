import type { PlayerView } from '@crypt-brawl/engine';
import { RULES } from '@crypt-brawl/engine';
import type { SeatView } from '@crypt-brawl/shared';
import { HeroAvatar } from '../art/HeroAvatar.js';
import { SymbolIcon } from '../art/SymbolIcon.js';
import { cardDef, HERO_THEME, heroName, heroShortName } from '../lib/cards.js';
import { useStore, type Effect } from '../store.js';

interface Props {
  player: PlayerView;
  seat: SeatView | undefined;
  isActive: boolean;
  isYou: boolean;
  isHost: boolean;
  effects: Effect[];
  /** Tapping the panel chooses this player as a target. */
  onTarget?: (() => void) | undefined;
  targeted?: boolean;
  hitCount?: number;
  /** Tapping a guard chooses it (Melt Armor). */
  onGuard?: ((guardUid: string) => void) | undefined;
  selectedGuard?: string | null;
}

const effectColor: Record<Effect['kind'], string> = {
  damage: 'text-red-400',
  heal: 'text-emerald-400',
  guard: 'text-sky-300',
  out: 'text-stone-100',
};

export function HpBar({ hp }: { hp: number }) {
  const pct = Math.max(0, Math.min(100, (hp / RULES.maxHp) * 100));
  const color = hp > 6 ? 'bg-emerald-500' : hp > 3 ? 'bg-amber-400' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2" aria-label={`${hp} HP`}>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-800">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-12 text-right text-sm font-bold tabular-nums">{hp} HP</span>
    </div>
  );
}

export function PlayerPanel(props: Props) {
  const {
    player,
    seat,
    isActive,
    isYou,
    isHost,
    effects,
    onTarget,
    targeted,
    hitCount,
    onGuard,
    selectedGuard,
  } = props;
  const theme = HERO_THEME[player.heroId];
  const zoomCard = useStore((s) => s.zoomCard);
  const hit = effects.some((e) => e.kind === 'damage');
  const name = seat?.displayName ?? 'Player';

  const header = (
    <div className="flex items-start justify-between gap-1.5 sm:gap-2">
      <HeroAvatar heroId={player.heroId} className="size-7 sm:size-11" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">
          {name}
          {isYou && <span className="ml-1 text-xs font-normal text-stone-400">(you)</span>}
          {isHost && <span className="ml-1 text-xs font-normal text-amber-300">host</span>}
        </p>
        <p className={`truncate text-xs ${theme.text}`}>
          <span className="sm:hidden">{heroShortName(player.heroId)}</span>
          <span className="hidden sm:inline">{heroName(player.heroId)}</span>
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end text-[11px] text-stone-400">
        <span>✋ {player.handCount}</span>
        <span>
          🂠 {player.drawPileCount} · 🗑 {player.discardPile.length}
        </span>
      </div>
    </div>
  );

  return (
    <div
      className={`relative rounded-xl border bg-gradient-to-b p-2 transition sm:p-3 ${theme.bg} ${
        isActive ? `border-transparent ring-2 ${theme.ring}` : 'border-stone-800'
      } ${player.knockedOut ? 'opacity-40 grayscale' : ''} ${hit ? 'animate-shake' : ''} ${
        targeted
          ? 'ring-4 ring-red-500'
          : onTarget
            ? 'outline-2 outline-offset-2 outline-dashed outline-red-400'
            : ''
      }`}
      data-testid={`player-${player.id}`}
    >
      {onTarget ? (
        <button
          type="button"
          onClick={onTarget}
          className="absolute inset-0 z-10 rounded-xl hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-red-400"
          aria-label={`Target ${name}`}
        >
          <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-white shadow">
            Tap to target
          </span>
        </button>
      ) : null}
      {targeted && (
        <span className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white shadow">
          🎯 Target
        </span>
      )}
      {header}
      <div className="mt-2">
        <HpBar hp={player.hp} />
      </div>
      <div
        className={`mt-2 flex flex-wrap gap-1 ${player.guards.length ? '' : 'hidden sm:flex sm:min-h-7'}`}
      >
        {player.guards.map((guard) => {
          const selected = selectedGuard === guard.card.uid;
          const chip = (
            <>
              <SymbolIcon kind="guard" className="inline size-3 align-[-2px]" /> {guard.durability}
              <span className="ml-1 hidden text-stone-300 sm:inline">
                {cardDef(guard.card.cardId).name}
              </span>
            </>
          );
          const cls = `rounded-md px-1.5 py-0.5 text-xs font-semibold ${
            selected ? 'bg-red-600 text-white' : 'bg-sky-950 text-sky-200 ring-1 ring-sky-800'
          }`;
          return onGuard ? (
            <button
              key={guard.card.uid}
              type="button"
              className={`${cls} relative z-20 hover:bg-red-700`}
              onClick={() => onGuard(guard.card.uid)}
              aria-pressed={selected}
              aria-label={`Destroy ${cardDef(guard.card.cardId).name}`}
            >
              {chip}
            </button>
          ) : (
            <button
              key={guard.card.uid}
              type="button"
              className={`${cls} relative z-20 hover:brightness-125`}
              onClick={() => zoomCard(guard.card.cardId)}
              aria-label={`Read ${cardDef(guard.card.cardId).name}`}
            >
              {chip}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex items-center gap-2 text-[11px]">
        {player.knockedOut && <span className="font-bold text-red-300">Knocked out</span>}
        {seat && !seat.connected && !seat.left && !player.knockedOut && (
          <span className="text-amber-300">Reconnecting…</span>
        )}
        {seat?.left && <span className="text-stone-400">Left</span>}
        {isActive && !player.knockedOut && (
          <span className="font-semibold text-amber-200">
            {isYou ? 'Your turn' : 'Taking their turn'}
          </span>
        )}
        {hitCount ? (
          <span className="font-bold text-red-300">
            × {hitCount} hit{hitCount > 1 ? 's' : ''}
          </span>
        ) : null}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-1/3 flex justify-center gap-2">
        {effects.map((effect) => (
          <span
            key={effect.id}
            className={`animate-float text-2xl font-black drop-shadow ${effectColor[effect.kind]}`}
          >
            {effect.text}
          </span>
        ))}
      </div>
    </div>
  );
}
