import type { PlayChoices } from './actions.js';
import type { Effect } from './cards.js';
import { dealDamage, drawCards, getPlayer, heal, opponentsOf, type Ctx } from './context.js';
import { randomInt } from './rng.js';
import type { PlayerState } from './state.js';

function discardRandom(ctx: Ctx, victim: PlayerState): void {
  if (victim.knockedOut || victim.hand.length === 0) return; // E6
  const [card] = victim.hand.splice(randomInt(ctx.state.rng, victim.hand.length), 1);
  if (!card) return;
  victim.discardPile.push(card);
  ctx.events.push({ type: 'CARD_DISCARDED', playerId: victim.id, card, reason: 'random' });
}

/** Resolves one effect of a card played by `player`. Choices were validated beforehand. */
export function resolveEffect(
  ctx: Ctx,
  player: PlayerState,
  effect: Effect,
  choices: PlayChoices,
): void {
  const { state } = ctx;
  const target = () => getPlayer(state, choices.target!);

  switch (effect.type) {
    case 'STRIKE':
      dealDamage(ctx, player.id, target(), effect.amount);
      return;

    case 'GUARD':
      // The card itself becomes the guard once it has resolved (R-8.1).
      return;

    case 'MEND':
      heal(ctx, player, effect.amount);
      return;

    case 'DRAW':
      drawCards(ctx, player, effect.amount, 'effect');
      return;

    case 'SURGE':
      state.playsRemaining += 1;
      ctx.events.push({
        type: 'PLAYS_GRANTED',
        playerId: player.id,
        count: 1,
        playsRemaining: state.playsRemaining,
      });
      return;

    case 'STRIKE_EACH_OPPONENT': // E2
      for (const opponent of opponentsOf(state, player.id)) {
        dealDamage(ctx, player.id, opponent, effect.amount);
      }
      return;

    case 'STRIKE_PER_HIT': // Flurry; E9 skips knocked-out targets
      for (const id of choices.hitTargets ?? []) {
        dealDamage(ctx, player.id, getPlayer(state, id), effect.amount);
      }
      return;

    case 'GUARD_SLAM': {
      // E8: uses the current total durability of your own guards, capped.
      const total = player.guards.reduce((sum, g) => sum + g.durability, 0);
      dealDamage(ctx, player.id, target(), Math.min(effect.cap, total));
      return;
    }

    case 'REPAIR_GUARDS':
      for (const guard of player.guards) guard.durability = guard.maxDurability;
      if (player.guards.length > 0)
        ctx.events.push({ type: 'GUARDS_REPAIRED', playerId: player.id });
      return;

    case 'DESTROY_GUARD': {
      if (choices.guardUid === undefined) return; // R-10.3: optional
      for (const owner of state.players) {
        const index = owner.guards.findIndex((g) => g.card.uid === choices.guardUid);
        if (index === -1) continue;
        const [guard] = owner.guards.splice(index, 1);
        if (!guard) return;
        owner.discardPile.push(guard.card);
        ctx.events.push({ type: 'GUARD_DESTROYED', ownerId: owner.id, card: guard.card });
        return;
      }
      return;
    }

    case 'CYCLE_HAND': {
      const uids = choices.discardUids ?? [];
      for (const uid of uids) {
        const index = player.hand.findIndex((c) => c.uid === uid);
        const [card] = player.hand.splice(index, 1);
        if (!card) continue;
        player.discardPile.push(card);
        ctx.events.push({ type: 'CARD_DISCARDED', playerId: player.id, card, reason: 'cycle' });
      }
      drawCards(ctx, player, uids.length + effect.bonus, 'effect'); // E5
      return;
    }

    case 'LEECH': {
      // R-7.3, E1: heal only by damage that reached HP.
      const hpDamage = dealDamage(ctx, player.id, target(), effect.amount);
      heal(ctx, player, hpDamage);
      return;
    }

    case 'RECOVER_FROM_DISCARD': {
      if (choices.recoverUid === undefined) return; // R-10.3: optional
      const index = player.discardPile.findIndex((c) => c.uid === choices.recoverUid);
      const [card] = player.discardPile.splice(index, 1);
      if (!card) return;
      player.hand.push(card);
      ctx.events.push({ type: 'CARD_RECOVERED', playerId: player.id, card });
      return;
    }

    case 'RANDOM_DISCARD':
      if (effect.scope === 'each_opponent') {
        for (const opponent of opponentsOf(state, player.id)) discardRandom(ctx, opponent);
      } else {
        discardRandom(ctx, target());
      }
      return;
  }
}
