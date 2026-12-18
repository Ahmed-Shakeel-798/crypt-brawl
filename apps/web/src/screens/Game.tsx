import type { GameView, PlayerView } from '@crypt-brawl/engine';
import type { RoomView } from '@crypt-brawl/shared';
import { ActionLog } from '../components/ActionLog.js';
import { CardFace, RulesText } from '../components/CardFace.js';
import { PlayerPanel } from '../components/PlayerPanel.js';
import { SoundToggle } from '../components/SoundToggle.js';
import { Button } from '../components/ui.js';
import { rulesText } from '@crypt-brawl/game-data';
import { cardDef, describeCard, HERO_THEME, heroName } from '../lib/cards.js';
import { missingChoice, type PlayDraft } from '../lib/draft.js';
import { useState } from 'react';
import { useStore } from '../store.js';

/** Opponents in turn order, starting with the player after you. */
function opponentsInOrder(game: GameView, myId: string): PlayerView[] {
  const seat = game.players.findIndex((p) => p.id === myId);
  return [...game.players.slice(seat + 1), ...game.players.slice(0, seat)];
}

function DraftBar({ draft, game }: { draft: PlayDraft; game: GameView }) {
  const { playDraft, cancelDraft, tapDiscard } = useStore.getState();
  const busy = useStore((s) => s.busy);
  const card = cardDef(draft.cardId);
  const missing = missingChoice(draft);
  const me = game.players.find((p) => p.id === game.you?.id);
  const eligible = (me?.discardPile ?? []).filter(
    (c) => !draft.needs.recoverExclude.includes(c.cardId),
  );

  const hints: string[] = [];
  if (missing) hints.push(`${missing} — tap their panel above.`);
  if (draft.needs.guard) {
    hints.push(draft.guardUid ? 'Guard chosen.' : 'Tap a guard to destroy it (optional).');
  }
  if (draft.needs.discardUpTo > 0) {
    hints.push(
      `Tap up to ${draft.needs.discardUpTo} other cards in your hand to discard (${draft.discardUids.length} chosen).`,
    );
  }
  if (draft.needs.recover) {
    hints.push(
      eligible.length
        ? 'Pick a card to take back (optional).'
        : 'Your discard pile has nothing to take back.',
    );
  }

  return (
    <div
      className="rounded-xl border border-amber-700/60 bg-stone-900/95 p-3"
      data-testid="draft-bar"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            Playing <span className="text-amber-300">{card.name}</span>
          </p>
          <p className="text-sm text-stone-200">
            <RulesText text={rulesText(card)} />
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={cancelDraft}>
            Cancel
          </Button>
          <Button onClick={() => void playDraft()} disabled={busy || missing !== null}>
            Play {card.name}
          </Button>
        </div>
      </div>
      {hints.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-sm text-stone-300">
          {hints.map((hint) => (
            <li key={hint}>{hint}</li>
          ))}
        </ul>
      )}
      {draft.needs.recover && eligible.length > 0 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {eligible.map((c) => (
            <CardFace
              key={c.uid}
              cardId={c.cardId}
              size="sm"
              selected={draft.recoverUid === c.uid}
              onClick={() => tapDiscard(c.uid)}
              label={`Take back ${cardDef(c.cardId).name}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Results({ game, room, myId }: { game: GameView; room: RoomView; myId: string }) {
  const { backToLobby, leaveRoom } = useStore.getState();
  const winner = game.players.find((p) => p.id === game.winnerId);
  const winnerName = room.seats.find((s) => s.id === game.winnerId)?.displayName ?? 'Someone';
  const isHost = room.hostId === myId;
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/80 p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-stone-700 bg-stone-900 p-6 text-center shadow-2xl">
        <p className="text-sm uppercase tracking-widest text-stone-400">Match over</p>
        <h2 id="result-title" className="mt-2 text-3xl font-black">
          {game.winnerId === myId ? 'You win!' : `${winnerName} wins`}
        </h2>
        {winner && (
          <p className={`mt-1 ${HERO_THEME[winner.heroId].text}`}>{heroName(winner.heroId)}</p>
        )}
        <div className="mt-6 flex flex-col gap-2">
          {isHost ? (
            <Button onClick={() => void backToLobby()}>Back to lobby for a rematch</Button>
          ) : (
            <p className="text-sm text-stone-400">Waiting for the host to start a rematch…</p>
          )}
          <Button variant="ghost" onClick={() => void leaveRoom()}>
            Leave room
          </Button>
        </div>
      </div>
    </div>
  );
}

export function Game() {
  const game = useStore((s) => s.game)!;
  const room = useStore((s) => s.room)!;
  const session = useStore((s) => s.session)!;
  const draft = useStore((s) => s.draft);
  const effects = useStore((s) => s.effects);
  const log = useStore((s) => s.log);
  const lastPlay = useStore((s) => s.lastPlay);
  const { selectCard, tapOpponent, tapGuard, tapHandCard, leaveRoom, zoomCard } =
    useStore.getState();

  const myId = session.playerId;
  const me = game.players.find((p) => p.id === myId);
  const seatOf = (id: string) => room.seats.find((s) => s.id === id);
  const nameOf = (id: string) => seatOf(id)?.displayName ?? 'Someone';
  const myTurn = game.status === 'playing' && game.activePlayerId === myId;
  const opponents = opponentsInOrder(game, myId);
  const wantsOpponent = draft !== null && missingChoice(draft) !== null;
  const hand = game.you?.hand ?? [];

  const [showLog, setShowLog] = useState(false);
  const recent = log.slice(-3);

  const leave = () => {
    if (game.status !== 'playing' || window.confirm('Leave the match? You will forfeit.'))
      void leaveRoom();
  };

  return (
    <div className="mx-auto flex h-dvh max-w-6xl flex-col gap-2 overflow-hidden px-2 py-2 sm:gap-3 sm:px-4 sm:py-3">
      <header className="flex shrink-0 items-center justify-between gap-3 text-sm">
        <p className="font-mono text-stone-400">
          Room <span className="font-bold text-stone-200">{room.code}</span>
        </p>
        <p className="font-semibold" role="status" aria-live="polite">
          {game.status === 'finished'
            ? 'Match over'
            : myTurn
              ? `Your turn — ${game.playsRemaining} play${game.playsRemaining === 1 ? '' : 's'} left`
              : `${nameOf(game.activePlayerId)}'s turn`}
        </p>
        <div className="flex items-center gap-1">
          <SoundToggle />
          <Button variant="ghost" className="px-2 py-1 text-sm" onClick={leave}>
            Leave
          </Button>
        </div>
      </header>

      <section
        aria-label="Opponents"
        className={`grid shrink-0 gap-2 sm:gap-3 ${opponents.length === 1 ? 'grid-cols-1 sm:mx-auto sm:w-1/2' : opponents.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}
      >
        {opponents.map((p) => {
          const targetable = wantsOpponent && !p.knockedOut;
          return (
            <PlayerPanel
              key={p.id}
              player={p}
              seat={seatOf(p.id)}
              isActive={game.activePlayerId === p.id && game.status === 'playing'}
              isYou={false}
              isHost={room.hostId === p.id}
              effects={effects.filter((e) => e.playerId === p.id)}
              onTarget={targetable ? () => tapOpponent(p.id) : undefined}
              targeted={draft?.target === p.id}
              hitCount={draft?.hits.filter((h) => h === p.id).length ?? 0}
              onGuard={draft?.needs.guard ? tapGuard : undefined}
              selectedGuard={draft?.guardUid ?? null}
            />
          );
        })}
      </section>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1fr_300px]">
        <section
          aria-label="Battlefield"
          className="flex min-h-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed border-stone-800 p-2"
        >
          {lastPlay ? (
            <>
              <p className="hidden text-sm text-stone-400 sm:block">
                {nameOf(lastPlay.playerId)} played
              </p>
              <div key={lastPlay.id} className="hidden animate-pop sm:block">
                <CardFace
                  cardId={lastPlay.cardId}
                  size="fill"
                  className="w-[clamp(96px,22vh,180px)]"
                  onClick={() => zoomCard(lastPlay.cardId)}
                  label={`Read ${cardDef(lastPlay.cardId).name}`}
                />
              </div>
              <button
                type="button"
                key={`m${lastPlay.id}`}
                onClick={() => zoomCard(lastPlay.cardId)}
                className="animate-pop text-sm sm:hidden"
                aria-label={`Read ${cardDef(lastPlay.cardId).name}`}
              >
                {nameOf(lastPlay.playerId)} played{' '}
                <span className="font-bold text-amber-300 underline decoration-dotted underline-offset-2">
                  {cardDef(lastPlay.cardId).name}
                </span>{' '}
                <span className="text-stone-300">
                  <RulesText text={describeCard(lastPlay.cardId)} />
                </span>
              </button>
            </>
          ) : (
            <p className="text-sm text-stone-500">Cards played will appear here.</p>
          )}
          <button
            type="button"
            onClick={() => setShowLog(true)}
            className="mt-1 w-full max-w-md rounded-lg bg-stone-900/80 px-3 py-1 text-left text-xs text-stone-300 lg:hidden"
            aria-label="Show the full action log"
          >
            {recent.length
              ? recent.map((e) => (
                  <span key={e.id} className="block truncate">
                    {e.text}
                  </span>
                ))
              : 'Action log'}
          </button>
        </section>
        <div className="hidden min-h-0 lg:block">
          <ActionLog entries={log} />
        </div>
      </div>

      {showLog && (
        <div
          className="fixed inset-0 z-30 flex flex-col bg-stone-950/95 p-3 lg:hidden"
          role="dialog"
          aria-label="Action log"
        >
          <div className="mb-2 flex justify-end">
            <Button variant="secondary" onClick={() => setShowLog(false)}>
              Close
            </Button>
          </div>
          <div className="min-h-0 flex-1">
            <ActionLog entries={log} />
          </div>
        </div>
      )}

      <section aria-label="Your hero and hand" className="flex shrink-0 flex-col gap-2">
        {draft && <DraftBar draft={draft} game={game} />}
        <div className="grid gap-2 md:grid-cols-[280px_1fr] md:items-end md:gap-3">
          {me && (
            <PlayerPanel
              player={me}
              seat={seatOf(myId)}
              isActive={myTurn}
              isYou
              isHost={room.hostId === myId}
              effects={effects.filter((e) => e.playerId === myId)}
              onGuard={draft?.needs.guard ? tapGuard : undefined}
              selectedGuard={draft?.guardUid ?? null}
            />
          )}
          <div className="min-w-0">
            <p className="px-1 text-[11px] text-stone-500">
              Tap a card to play it · press and hold (or right-click) to read it
            </p>
            <div
              className="flex gap-2 overflow-x-auto px-1 pt-4 pb-1"
              role="list"
              aria-label="Your hand"
            >
              {hand.map((card) => {
                const discarding =
                  draft !== null && draft.needs.discardUpTo > 0 && card.uid !== draft.cardUid;
                const onClick = discarding
                  ? () => tapHandCard(card.uid)
                  : myTurn
                    ? () => selectCard(card.uid, card.cardId)
                    : undefined;
                return (
                  <div role="listitem" key={card.uid}>
                    <CardFace
                      cardId={card.cardId}
                      selected={draft?.cardUid === card.uid}
                      marked={draft?.discardUids.includes(card.uid) ?? false}
                      disabled={!myTurn}
                      onClick={onClick ?? (() => {})}
                      label={
                        discarding
                          ? `Discard ${cardDef(card.cardId).name}`
                          : `Select ${cardDef(card.cardId).name}`
                      }
                    />
                  </div>
                );
              })}
              {hand.length === 0 && me?.knockedOut && (
                <p className="text-stone-500">You were knocked out. Watch the rest!</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {game.status === 'finished' && <Results game={game} room={room} myId={myId} />}
    </div>
  );
}
