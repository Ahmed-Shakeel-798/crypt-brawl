import { RULES } from '@crypt-brawl/engine';
import { HERO_LIST } from '@crypt-brawl/game-data';
import { useState } from 'react';
import { HeroAvatar } from '../art/HeroAvatar.js';
import { SoundToggle } from '../components/SoundToggle.js';
import { Button, Panel } from '../components/ui.js';
import { HERO_THEME, heroName } from '../lib/cards.js';
import { useStore } from '../store.js';

export function Lobby() {
  const room = useStore((s) => s.room)!;
  const session = useStore((s) => s.session)!;
  const { pickHero, setReady, startGame, leaveRoom } = useStore.getState();
  const busy = useStore((s) => s.busy);
  const [copied, setCopied] = useState(false);

  const me = room.seats.find((s) => s.id === session.playerId);
  const isHost = room.hostId === session.playerId;
  const takenBy = new Map(room.seats.filter((s) => s.heroId).map((s) => [s.heroId!, s]));
  const everyoneReady = room.seats.every((s) => s.ready && s.connected);
  const startProblem =
    room.seats.length < RULES.minPlayers
      ? `Waiting for at least ${RULES.minPlayers} players`
      : !everyoneReady
        ? 'Waiting for everyone to pick a hero and be ready'
        : null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-stone-400">Room code</p>
          <p className="font-mono text-4xl font-black tracking-[0.3em]" data-testid="room-code">
            {room.code}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SoundToggle />
          <Button variant="secondary" onClick={() => void copyLink()}>
            {copied ? 'Link copied!' : 'Copy invite link'}
          </Button>
          <Button variant="ghost" onClick={() => void leaveRoom()}>
            Leave
          </Button>
        </div>
      </header>

      <Panel>
        <h2 className="mb-3 font-bold">
          Players ({room.seats.length}/{RULES.maxPlayers})
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {room.seats.map((seat) => (
            <li
              key={seat.id}
              className="flex items-center justify-between rounded-lg bg-stone-950/60 px-3 py-2"
            >
              <span className="min-w-0 truncate">
                <span className="font-semibold">{seat.displayName}</span>
                {seat.id === session.playerId && (
                  <span className="ml-1 text-xs text-stone-400">(you)</span>
                )}
                {seat.id === room.hostId && (
                  <span className="ml-1 text-xs text-amber-300">host</span>
                )}
                <span
                  className={`ml-2 text-sm ${seat.heroId ? HERO_THEME[seat.heroId].text : 'text-stone-500'}`}
                >
                  {seat.heroId ? heroName(seat.heroId) : 'choosing…'}
                </span>
              </span>
              <span className="ml-2 shrink-0 text-sm">
                {!seat.connected ? (
                  <span className="text-amber-300">reconnecting…</span>
                ) : seat.ready ? (
                  <span className="text-emerald-400">✓ ready</span>
                ) : (
                  <span className="text-stone-500">not ready</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <section aria-labelledby="pick-heading">
        <h2 id="pick-heading" className="mb-3 font-bold">
          Pick your hero
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {HERO_LIST.map((hero) => {
            const owner = takenBy.get(hero.id);
            const mine = owner?.id === session.playerId;
            const taken = owner && !mine;
            return (
              <button
                key={hero.id}
                type="button"
                disabled={busy || Boolean(taken)}
                onClick={() => void pickHero(mine ? null : hero.id)}
                aria-pressed={mine}
                className={`rounded-xl border bg-gradient-to-b p-4 text-left transition ${HERO_THEME[hero.id].bg} ${
                  mine
                    ? `border-transparent ring-4 ${HERO_THEME[hero.id].ring}`
                    : 'border-stone-800 hover:border-stone-600'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <HeroAvatar heroId={hero.id} className="mb-2 size-14" />
                <p className={`font-bold ${HERO_THEME[hero.id].text}`}>{hero.name}</p>
                <p className="text-xs text-stone-400">{hero.title}</p>
                <p className="mt-2 text-sm text-stone-300">{hero.style}</p>
                {taken && (
                  <p className="mt-2 text-xs text-stone-400">Taken by {owner.displayName}</p>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-end">
        <Button
          variant={me?.ready ? 'secondary' : 'primary'}
          disabled={busy || !me?.heroId}
          onClick={() => void setReady(!me?.ready)}
        >
          {me?.ready ? 'Not ready' : me?.heroId ? "I'm ready" : 'Pick a hero first'}
        </Button>
        {isHost ? (
          <Button
            disabled={busy || startProblem !== null}
            onClick={() => void startGame()}
            title={startProblem ?? ''}
          >
            Start the brawl
          </Button>
        ) : (
          <p className="text-sm text-stone-400">The host starts the match.</p>
        )}
      </div>
      {isHost && startProblem && (
        <p className="text-right text-sm text-stone-500">{startProblem}</p>
      )}
    </main>
  );
}
