/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  THE HEURISTIC BOT
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * A computer player that chooses its moves with rules of thumb ("heuristics")
 * instead of at random. Read this file top to bottom: each numbered section is
 * one idea. docs/HEURISTIC_BOT.md explains the same ideas without code.
 *
 * The whole bot, in one sentence:
 *
 *     Try every move I could make this turn on a copy of the game,
 *     give each resulting position a score, and play the move
 *     that leads to the best score.
 *
 * That needs three parts:
 *
 *   1. MOVE GENERATION   what moves can I make right now?          (section 4)
 *   2. SEARCH            what happens after each one, including
 *                        the follow-up plays I get this turn?       (section 5)
 *   3. EVALUATION        how good is the position I end up in?      (section 3)
 *
 * The evaluation function is the "heuristic": a hand-written formula that
 * guesses how good a position is ("I have 8 HP and a guard, they have 3 HP: good
 * for me"). It doesn't know the future; it's an educated guess, and the bot is
 * exactly as smart as that guess. Nothing here learns: the same position always
 * gets the same move.
 *
 * The bot plays fair: it never looks at cards a real player couldn't see
 * (section 6).
 */
import {
  alivePlayers,
  applyAction,
  cardNeeds,
  seedRng,
  shuffle,
  nextUint32,
  type CardDefinition,
  type Catalog,
  type GameAction,
  type GameState,
  type PlayChoices,
  type PlayerId,
  type PlayerState,
  type RngState,
} from '@crypt-brawl/engine';

// ─────────────────────────────────────────────────────────────────────────────
// 1. WEIGHTS: the knobs of the heuristic
// ─────────────────────────────────────────────────────────────────────────────
//
// The evaluation (section 3) adds up features of a position, each multiplied
// by a weight. The weights say how much each thing matters compared with the
// others. They are hand-picked guesses: tuning them (by hand, or automatically
// through self-play) is how you make the bot stronger.
//
// Positive weight = good for me. Negative = bad for me.

export const WEIGHTS = {
  /** Winning or losing outweighs everything else. */
  win: 1_000,
  /** Each of my hit points. */
  myHp: 1.0,
  /** Extra worry per HP below `dangerHp`: low HP is worse than it looks, because one
   *  big hit ends the game. */
  danger: -1.5,
  dangerHp: 4,
  /** Each point of durability on my guards. Slightly less than an HP: a guard can be
   *  destroyed (Melt Armor) or go unused. */
  myGuard: 0.8,
  /** Each card in my hand: a card is a future play. */
  myCard: 0.6,
  /** How good the cards in my hand are (section 2), on top of how many there are. */
  handQuality: 0.15,
  /** An extra play still to use this turn (only counts if the search stops mid-turn). */
  playLeft: 1.0,

  /** Each opponent HP still standing. */
  oppHp: -1.0,
  /** Each point of durability on an opponent's guards. */
  oppGuard: -0.7,
  /** Each card in an opponent's hand. */
  oppCard: -0.3,
  /** Knocking an opponent out. With 3–4 players it's one fewer enemy, so it's worth a
   *  lot more than the HP it took. */
  knockout: 12,
  /** The opponent with the strongest position counts this much more (focus the leader). */
  leaderFocus: 0.25,
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. CARD VALUES: roughly how good is a card to hold?
// ─────────────────────────────────────────────────────────────────────────────
//
// A static guess at a card's worth, from its effects: dealing 2 damage is worth
// about 2, an extra play about 1, and so on. Used for two things:
//   • the "hand quality" part of the evaluation, and
//   • choosing which cards to throw away with Kindling (the cheapest ones).

export function cardValue(card: CardDefinition): number {
  let value = 0;
  for (const effect of card.effects) {
    switch (effect.type) {
      case 'STRIKE':
        value += effect.amount;
        break;
      case 'GUARD':
        value += 0.9 * effect.durability;
        break;
      case 'MEND':
        value += 0.8 * effect.amount;
        break;
      case 'DRAW':
        value += 0.7 * effect.amount;
        break;
      case 'SURGE':
        value += 1;
        break;
      case 'STRIKE_EACH_OPPONENT':
        value += 1.5 * effect.amount;
        break;
      case 'STRIKE_PER_HIT':
        value += effect.hits * effect.amount;
        break;
      case 'LEECH':
        value += 1.6 * effect.amount;
        break;
      case 'GUARD_SLAM':
      case 'RECOVER_FROM_DISCARD':
        value += 2;
        break;
      case 'DESTROY_GUARD':
      case 'CYCLE_HAND':
        value += 1.5;
        break;
      case 'REPAIR_GUARDS':
        value += 1;
        break;
      case 'RANDOM_DISCARD':
        value += 0.7;
        break;
    }
  }
  return value;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. THE EVALUATION FUNCTION (the heuristic itself)
// ─────────────────────────────────────────────────────────────────────────────
//
// Turns a whole game position into one number: "how good is this for me?"
// Bigger is better. It's a weighted sum of features:
//
//   score = myHp·w1 + myGuards·w2 + myCards·w3 + …
//         − oppHp·w4 − oppGuards·w5 − …
//         ± knockouts, win or loss
//
// It only uses things a real player can see: HP, guards, how many cards
// everyone holds. For my own hand it uses the cards I actually know; cards I'd
// draw during the turn count as an average card, because I can't know them yet.

/** What the bot knows at decision time, shared by every evaluation of one decision. */
interface Knowledge {
  me: PlayerId;
  catalog: Catalog;
  /** Cards I could see when I made the decision (my hand and my discard pile). */
  known: Set<string>;
  /** The average card value of my deck, for cards I haven't seen yet. */
  averageCard: number;
  /** Extra weight per opponent: the leader gets `1 + leaderFocus`, others 1. */
  focus: Map<PlayerId, number>;
}

const guardTotal = (p: PlayerState) => p.guards.reduce((sum, g) => sum + g.durability, 0);

export function evaluate(state: GameState, k: Knowledge): number {
  // A finished game is simply won or lost.
  if (state.status === 'finished') return state.winnerId === k.me ? WEIGHTS.win : -WEIGHTS.win;
  const me = state.players.find((p) => p.id === k.me)!;
  if (me.knockedOut) return -WEIGHTS.win;

  let score = 0;

  // My side.
  score += WEIGHTS.myHp * me.hp;
  score += WEIGHTS.danger * Math.max(0, WEIGHTS.dangerHp - me.hp);
  score += WEIGHTS.myGuard * guardTotal(me);
  score += WEIGHTS.myCard * me.hand.length;
  let quality = 0;
  for (const card of me.hand) {
    quality += k.known.has(card.uid) ? cardValue(k.catalog.cards[card.cardId]!) : k.averageCard;
  }
  score += WEIGHTS.handQuality * quality;
  if (state.activePlayerId === k.me) score += WEIGHTS.playLeft * state.playsRemaining;

  // Each opponent.
  for (const opp of state.players) {
    if (opp.id === k.me) continue;
    if (opp.knockedOut) {
      score += WEIGHTS.knockout;
      continue;
    }
    const focus = k.focus.get(opp.id) ?? 1;
    score +=
      focus *
      (WEIGHTS.oppHp * opp.hp +
        WEIGHTS.oppGuard * guardTotal(opp) +
        WEIGHTS.oppCard * opp.hand.length);
  }
  return score;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. MOVE GENERATION: every legal play I could make
// ─────────────────────────────────────────────────────────────────────────────
//
// A move is "play this card, with these choices". cardNeeds() says which
// choices a card asks for; we list every sensible combination:
//
//   Strike-type cards    → each living opponent as the target
//   Flurry (3 hits)      → every way to spread the hits (at most 3×3×3 = 27)
//   Melt Armor           → each opponent's guard, or no guard
//   Kindling             → throw away my 0, 1, 2 or 3 weakest other cards
//   Raise the Fallen     → each different card in my discard pile
//
// Two copies of the same card give the same moves, so each card name is listed
// once. Only cards in `playable` are used: see section 5 for why.

function combinations<T>(options: readonly T[], length: number): T[][] {
  if (length === 0) return [[]];
  return combinations(options, length - 1).flatMap((rest) => options.map((o) => [...rest, o]));
}

export function legalPlays(
  state: GameState,
  me: PlayerId,
  catalog: Catalog,
  playable: (uid: string) => boolean = () => true,
): GameAction[] {
  const self = state.players.find((p) => p.id === me)!;
  const opponents = alivePlayers(state).filter((p) => p.id !== me);
  const plays: GameAction[] = [];
  const seen = new Set<string>();

  for (const card of self.hand) {
    if (!playable(card.uid) || seen.has(card.cardId)) continue;
    seen.add(card.cardId);
    const def = catalog.cards[card.cardId]!;
    const needs = cardNeeds(def);

    // Each choice the card needs is a list of options; we take every combination.
    let options: PlayChoices[] = [{}];
    const extend = (values: PlayChoices[]) => {
      options = options.flatMap((o) => values.map((v) => ({ ...o, ...v })));
    };

    if (needs.target) extend(opponents.map((p) => ({ target: p.id })));
    if (needs.hits > 0) {
      const ids = opponents.map((p) => p.id);
      extend(combinations(ids, needs.hits).map((hitTargets) => ({ hitTargets })));
    }
    if (needs.guard) {
      const guards = opponents.flatMap((p) => p.guards);
      extend([{}, ...guards.map((g) => ({ guardUid: g.card.uid }))]);
    }
    if (needs.discardUpTo > 0) {
      const others = self.hand
        .filter((c) => c.uid !== card.uid)
        .sort((a, b) => cardValue(catalog.cards[a.cardId]!) - cardValue(catalog.cards[b.cardId]!));
      const most = Math.min(needs.discardUpTo, others.length);
      const counts = Array.from({ length: most + 1 }, (_, n) => n);
      extend(counts.map((n) => ({ discardUids: others.slice(0, n).map((c) => c.uid) })));
    }
    if (needs.recover) {
      const byName = new Map<string, string>();
      for (const c of self.discardPile) {
        if (!needs.recoverExclude.includes(c.cardId) && !byName.has(c.cardId)) {
          byName.set(c.cardId, c.uid);
        }
      }
      if (byName.size > 0) extend([...byName.values()].map((recoverUid) => ({ recoverUid })));
    }

    for (const choices of options) {
      plays.push({ type: 'PLAY_CARD', playerId: me, cardUid: card.uid, choices });
    }
  }
  return plays;
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. SEARCH: look ahead through the rest of my turn
// ─────────────────────────────────────────────────────────────────────────────
//
// Judging each card on its own isn't enough. Some cards give extra plays
// ("surge"), so the order matters: raising a guard *then* playing Shield Slam
// beats the other way round. So for every move we also try every follow-up
// play I'd get this turn, and score a move by the best line it leads to.
//
// This is a depth-first search over my own turn. It stops when:
//   • my turn is over (I've used all my plays) or the game ends,
//   • I've run out of cards I already knew about, or
//   • it has tried `NODE_BUDGET` positions (keeps each decision fast).
// The position where it stops gets scored by evaluate().
//
// Why only "cards I already knew about"? If I play a card that draws, I don't
// know what I'll draw until I've played it. Planning with that card would be
// cheating. (After the real play, the bot is asked again and *does* see it.)
//
// It doesn't look into the opponents' turns: that would need guessing their
// hands and their decisions. That's what a lookahead (Monte Carlo) bot adds.

const NODE_BUDGET = 600;

interface Line {
  score: number;
  action: GameAction | null;
}

function bestLine(state: GameState, k: Knowledge, budget: { left: number }): Line {
  const myTurn = state.status === 'playing' && state.activePlayerId === k.me;
  const plays = myTurn ? legalPlays(state, k.me, k.catalog, (uid) => k.known.has(uid)) : [];
  if (plays.length === 0 || budget.left <= 0) return { score: evaluate(state, k), action: null };

  let best: Line = { score: -Infinity, action: null };
  for (const action of plays) {
    if (budget.left <= 0) break;
    budget.left--;
    const result = applyAction(state, action, k.catalog); // a copy: `state` is untouched
    if (!result.ok) continue;
    const score = bestLine(result.state, k, budget).score;
    if (score > best.score) best = { score, action };
  }
  return best.action ? best : { score: evaluate(state, k), action: null };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. PLAYING FAIR: hide what the bot shouldn't know
// ─────────────────────────────────────────────────────────────────────────────
//
// The simulator hands the bot the full game state, which includes everyone's
// hands and the order of every deck. A real player can't see those, so before
// searching we make a "blind copy": every card a player can't see is shuffled
// back among the cards it could be. This is called *determinization*: replace
// the unknown parts with one plausible guess.
//
//   • Opponents' hands and draw piles: pooled together and re-dealt at random.
//     Same counts (public), different cards.
//   • My own draw pile: re-shuffled. I know which cards are in it, not the order.
//   • The game's random number generator: re-seeded, so random effects in the
//     search (a random discard, a reshuffle) don't reveal the real outcome.
//
// Because the evaluation only counts opponents' cards and scores unseen cards
// of mine as average, this barely changes the bot's choices, and it guarantees
// the bot can't benefit from hidden information. A test checks exactly that.

function blindCopy(state: GameState, me: PlayerId, rng: RngState): GameState {
  const copy: GameState = structuredClone(state);
  for (const p of copy.players) {
    if (p.id === me) {
      shuffle(rng, p.drawPile);
      continue;
    }
    const unseen = [...p.hand, ...p.drawPile];
    shuffle(rng, unseen);
    p.hand = unseen.slice(0, p.hand.length);
    p.drawPile = unseen.slice(p.hand.length);
  }
  copy.rng = seedRng(`blind:${nextUint32(rng)}`);
  return copy;
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. THE BOT: put it all together
// ─────────────────────────────────────────────────────────────────────────────
//
// Same shape as the random bot (bot.ts), so either can sit in any seat.
// Called once per play: if a card gives an extra play, it's called again.

export function heuristicAction(
  state: GameState,
  catalog: Catalog,
  playerId: PlayerId,
  rng: RngState,
): GameAction {
  const self = state.players.find((p) => p.id === playerId);
  if (!self || self.hand.length === 0) throw new Error(`${playerId} has no card to play`);

  // What I know: my hand, my discard pile (public), and my deck's average card.
  const known = new Set([...self.hand, ...self.discardPile].map((c) => c.uid));
  const deck = catalog.decks[self.heroId];
  const averageCard =
    deck.reduce((sum, id) => sum + cardValue(catalog.cards[id]!), 0) / deck.length;

  // Who to focus: the opponent with the strongest position (HP + guards + cards).
  const opponents = alivePlayers(state).filter((p) => p.id !== playerId);
  const strength = (p: PlayerState) => p.hp + guardTotal(p) + 0.5 * p.hand.length;
  const leader = opponents.reduce((a, b) => (strength(b) > strength(a) ? b : a));
  const focus = new Map(
    opponents.map((p) => [
      p.id,
      p === leader && opponents.length > 1 ? 1 + WEIGHTS.leaderFocus : 1,
    ]),
  );

  const k: Knowledge = { me: playerId, catalog, known, averageCard, focus };
  const line = bestLine(blindCopy(state, playerId, rng), k, { left: NODE_BUDGET });

  // The search always finds a move while I hold a card; this is only a safety net.
  return line.action ?? legalPlays(state, playerId, catalog)[0]!;
}
