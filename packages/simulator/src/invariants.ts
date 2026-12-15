import { RULES, type GameState } from '@crypt-brawl/engine';

/** Properties that must hold between any two actions. Returns a list of violations. */
export function checkInvariants(state: GameState): string[] {
  const problems: string[] = [];
  const uids = new Set<string>();
  const alive = state.players.filter((p) => !p.knockedOut);

  for (const p of state.players) {
    const zones = [...p.hand, ...p.drawPile, ...p.discardPile, ...p.guards.map((g) => g.card)];
    for (const card of zones) {
      if (uids.has(card.uid)) problems.push(`duplicate card uid ${card.uid}`);
      uids.add(card.uid);
    }
    if (p.hp < 0 || p.hp > RULES.maxHp) problems.push(`${p.id} has ${p.hp} HP`);
    if (p.knockedOut) {
      if (p.hp !== 0 || zones.length > 0) problems.push(`${p.id} is out but still has HP or cards`);
    } else {
      if (p.hp === 0) problems.push(`${p.id} has 0 HP but is not knocked out`);
      if (zones.length !== RULES.deckSize) {
        problems.push(`${p.id} has ${zones.length} cards, expected ${RULES.deckSize}`);
      }
    }
    for (const g of p.guards) {
      if (g.durability < 1 || g.durability > g.maxDurability) {
        problems.push(
          `${p.id} guard ${g.card.uid} has durability ${g.durability}/${g.maxDurability}`,
        );
      }
    }
  }

  if (state.status === 'playing') {
    const active = state.players.find((p) => p.id === state.activePlayerId);
    if (!active || active.knockedOut) problems.push('the active player is not in the game');
    if (active && active.hand.length === 0) problems.push('the active player has no card to play');
    if (state.playsRemaining < 1) problems.push(`playsRemaining is ${state.playsRemaining}`);
    if (alive.length < 2) problems.push('fewer than 2 heroes left but the match is still on');
    if (state.winnerId !== null) problems.push('a winner is set while still playing');
  } else {
    if (alive.length !== 1) problems.push(`${alive.length} heroes left at the end`);
    if (state.winnerId !== alive[0]?.id) problems.push('the winner is not the last hero standing');
  }
  return problems;
}
