/**
 * What the models are told. The system prompt holds everything that never changes
 * (rules, every hero and every card) and is generated from the game data, so it cannot
 * drift from the real cards. The turn prompt describes the position and lists the legal
 * choices with short numbers and names, which small models copy far more reliably than
 * long ids.
 */
import {
  cardNeeds,
  type CardDefinition,
  type CardInstance,
  type Catalog,
  type Effect,
  type GameView,
  type HeroId,
  type PlayerId,
} from '@crypt-brawl/engine';
import { CATALOG, HEROES, HERO_LIST, rulesText } from '@crypt-brawl/game-data';

function symbol(effect: Effect): string {
  switch (effect.type) {
    case 'STRIKE':
      return `⚔${effect.amount}`;
    case 'GUARD':
      return `🛡${effect.durability}`;
    case 'MEND':
      return `✚${effect.amount}`;
    case 'DRAW':
      return `📜${effect.amount}`;
    case 'SURGE':
      return '⚡';
    default:
      return '★';
  }
}

function symbols(card: CardDefinition): string {
  return card.power ? '★' : card.effects.map(symbol).join(' ');
}

function cardLine(card: CardDefinition): string {
  return `- ${card.name} [${symbols(card)}] (${card.copies} in deck): ${rulesText(card)}`;
}

const RULES = `You are playing CRYPT BRAWL, a card game for 2 to 4 heroes. Every hero is a player. You are one of them. The last hero standing wins.

## Setup
- Each hero starts with 10 HP and can never have more than 10 HP.
- Each hero has their own deck of 30 cards (listed below). Everyone starts with 3 cards in hand.
- Every hero in a match is different. The first player is chosen at random, then turns go around the table in seat order.

## Your turn
1. You draw 1 card. (In a 2-player match the very first player skips this draw on the first turn.)
2. You have 1 play. You MUST play exactly one card from your hand. You cannot pass.
3. Playing a card uses up 1 play, then the card's symbols happen in order, top to bottom.
4. Each ⚡ Surge symbol gives you 1 extra play, so you play another card. A card with one ⚡ costs you nothing: you spend 1 play and get 1 back. A card with ⚡ ⚡ gives you one more play than you had before.
5. When you have no plays left, your turn ends and the next hero goes. Unused plays are lost.

## Symbols
- ⚔ n  Strike: deal n damage to ONE opponent of your choice. You never damage yourself. If a card has several ⚔, they all hit the same opponent.
- 🛡 n  Guard: after the card resolves it stays in front of you as a guard with n durability, instead of going to your discard pile.
- ✚ n  Mend: heal n HP (never above 10).
- 📜 n  Draw: draw n cards.
- ⚡     Surge: you get 1 extra play this turn.
- ★     Power: a special effect written on the card.

## Damage and guards
- Damage to a hero is soaked up by that hero's guards first, oldest guard first. Each point of damage removes 1 durability.
- A guard that reaches 0 durability is destroyed and goes to its owner's discard pile. Leftover damage carries over to the next guard, and then to HP.
- Guards stay in play between turns and keep any damage they took. Guards do not heal unless a card says so. A hero can have any number of guards.
- Effects that "destroy a guard" remove it no matter its durability.

## Cards and decks
- If your hand is ever empty after a card finishes, you immediately draw 2 cards. This happens to every hero, even on someone else's turn.
- When you must draw and your draw pile is empty, your discard pile is shuffled to make a new draw pile. Guards in play are not shuffled.
- There is no hand size limit. Played cards go to their owner's discard pile (unless they became a guard).

## Knockouts
- A hero with 0 HP is knocked out: their hand, piles and guards leave the game, they take no more turns and cannot be targeted.
- When only one hero is left, that hero wins immediately.

## What you can see
- Everyone can see: every hero's HP, guards (with durability), discard pile, how many cards are in each hand and draw pile, whose turn it is, and every card played.
- Only you can see your own hand. Nobody knows the order of any draw pile.

## Choices
Some cards need choices: which opponent to hit, which guard to destroy, which cards to discard, which card to take back. The list of your choices each turn tells you exactly what each card needs. If a card says a choice is optional, you may answer "none" (or an empty list) and that part of the card does nothing.`;

const HOW_TO_ANSWER = `## How to answer
Every turn you get a message describing the table and a numbered list of the cards in your hand.
Reply with ONE JSON object and nothing else:
- "reasoning": one short sentence about why you chose this card.
- "card": the NUMBER of the card in your hand that you play.
- "target": the hero id of the opponent that card should hit (always give a living opponent, even if the card does not need one).
- Other fields (only when they appear in the message's answer format): "hit_targets", "guard", "discard", "recover".
You win by knocking out the other heroes while staying alive. Damage that is soaked by guards does not reduce HP, so look at your opponents' guards before you attack.`;

let cachedSystemPrompt: string | undefined;

/** The one system prompt both players get: rules, all four heroes and every card. */
export function buildSystemPrompt(catalog: Catalog = CATALOG): string {
  if (catalog === CATALOG && cachedSystemPrompt) return cachedSystemPrompt;
  const heroSections = HERO_LIST.map((hero) => {
    const cards = Object.values(catalog.cards).filter((c) => c.heroId === hero.id);
    const total = cards.reduce((sum, c) => sum + c.copies, 0);
    return [
      `### ${hero.name}, ${hero.title} (hero id: ${hero.id})`,
      `Style: ${hero.style}. Deck of ${total} cards:`,
      ...cards.map(cardLine),
    ].join('\n');
  });
  const prompt = [
    RULES,
    '## Heroes and their cards',
    'Each hero only plays cards from their own deck. [brackets] show the symbols in the order they happen.',
    ...heroSections,
    HOW_TO_ANSWER,
  ].join('\n\n');
  if (catalog === CATALOG) cachedSystemPrompt = prompt;
  return prompt;
}

/** What a model's numbers and names in its answer mean this turn. */
export interface Menu {
  hand: readonly CardInstance[];
  /** hero id -> player id of every living opponent. */
  opponents: ReadonlyMap<string, PlayerId>;
  /** "G1" -> guard card uid, for every guard in play. */
  guards: ReadonlyMap<string, string>;
  /** "D1" -> card uid, for your own discard pile. */
  discard: ReadonlyMap<string, string>;
  catalog: Catalog;
}

export interface TurnPrompt {
  text: string;
  menu: Menu;
  /** JSON schema for the reply, with the legal values filled in. */
  schema: object;
}

const guardText = (
  g: { card: CardInstance; durability: number; maxDurability: number },
  c: Catalog,
) => `${c.cards[g.card.cardId]?.name ?? g.card.cardId} (${g.durability}/${g.maxDurability})`;

const pileText = (cards: readonly CardInstance[], catalog: Catalog) =>
  cards.length === 0
    ? 'empty'
    : cards.map((c) => catalog.cards[c.cardId]?.name ?? c.cardId).join(', ');

export function buildTurnPrompt(
  view: GameView,
  recent: readonly string[],
  catalog: Catalog = CATALOG,
): TurnPrompt {
  const me = view.players.find((p) => p.id === view.you?.id);
  if (!view.you || !me) throw new Error('A turn prompt needs the active player’s own view');
  const heroName = (id: HeroId) => HEROES[id].name;
  const opponents = view.players.filter((p) => p.id !== me.id && !p.knockedOut);

  const guards = new Map<string, string>();
  const guardRows: string[] = [];
  for (const p of view.players.filter((x) => !x.knockedOut)) {
    for (const g of p.guards) {
      const label = `G${guards.size + 1}`;
      guards.set(label, g.card.uid);
      guardRows.push(`${label} = ${guardText(g, catalog)} on ${p.id === me.id ? 'YOU' : p.heroId}`);
    }
  }
  const discard = new Map<string, string>();
  const discardRows = me.discardPile.map((c, i) => {
    discard.set(`D${i + 1}`, c.uid);
    return `D${i + 1} = ${catalog.cards[c.cardId]?.name ?? c.cardId}`;
  });

  const handRows = view.you.hand.map((card, i) => {
    const def = catalog.cards[card.cardId]!;
    const needs = cardNeeds(def);
    const asks: string[] = [];
    if (needs.target) asks.push('needs "target" (an opponent)');
    if (needs.hits > 0) asks.push(`needs "hit_targets": ${needs.hits} opponents, one per hit`);
    if (needs.guard) asks.push('optional "guard": a G-label to destroy, or "none"');
    if (needs.discardUpTo > 0) {
      asks.push(`optional "discard": up to ${needs.discardUpTo} OTHER hand numbers to discard`);
    }
    if (needs.recover) asks.push('optional "recover": a D-label from your discard pile, or "none"');
    const extra = asks.length > 0 ? `  <- ${asks.join('; ')}` : '';
    return `${i + 1}. ${def.name} [${symbols(def)}]: ${rulesText(def)}${extra}`;
  });

  const lines: string[] = [
    `TURN ${view.turnNumber}. It is YOUR turn. You are ${heroName(me.heroId)} (hero id: ${me.heroId}).`,
    `Plays remaining this turn: ${view.playsRemaining}.`,
    '',
    `YOU: ${me.hp}/10 HP. Guards: ${me.guards.length ? me.guards.map((g) => guardText(g, catalog)).join(', ') : 'none'}. Draw pile: ${me.drawPileCount} cards. Discard pile: ${pileText(me.discardPile, catalog)}.`,
    'OPPONENTS:',
    ...opponents.map(
      (p) =>
        `- ${p.heroId} (${heroName(p.heroId)}): ${p.hp}/10 HP. Guards: ${p.guards.length ? p.guards.map((g) => guardText(g, catalog)).join(', ') : 'none'}. Hand: ${p.handCount} cards. Draw pile: ${p.drawPileCount}. Discard pile: ${pileText(p.discardPile, catalog)}.`,
    ),
    ...view.players.filter((p) => p.knockedOut).map((p) => `- ${p.heroId}: knocked out.`),
    '',
  ];
  if (recent.length > 0)
    lines.push('WHAT HAPPENED SINCE YOUR LAST TURN:', ...recent.map((r) => `- ${r}`), '');
  lines.push('YOUR HAND (play exactly one, answer with its number):', ...handRows, '');
  if (guardRows.length > 0)
    lines.push('GUARDS IN PLAY (for effects that destroy a guard):', ...guardRows, '');
  if (discardRows.length > 0)
    lines.push('YOUR DISCARD PILE (for effects that take a card back):', ...discardRows, '');

  const opponentIds = opponents.map((p) => p.heroId);
  const handNumbers = view.you.hand.map((_, i) => i + 1);
  const needsAny = view.you.hand.map((c) => cardNeeds(catalog.cards[c.cardId]!));
  const properties: Record<string, object> = {
    reasoning: { type: 'string' },
    card: { type: 'integer', enum: handNumbers },
    target: { type: 'string', enum: opponentIds },
  };
  if (needsAny.some((n) => n.hits > 0)) {
    properties.hit_targets = { type: 'array', items: { type: 'string', enum: opponentIds } };
  }
  if (needsAny.some((n) => n.guard)) {
    properties.guard = { type: 'string', enum: ['none', ...guards.keys()] };
  }
  if (needsAny.some((n) => n.discardUpTo > 0)) {
    properties.discard = { type: 'array', items: { type: 'integer', enum: handNumbers } };
  }
  if (needsAny.some((n) => n.recover)) {
    properties.recover = { type: 'string', enum: ['none', ...discard.keys()] };
  }
  lines.push(
    `Answer with JSON containing: ${Object.keys(properties)
      .map((k) => `"${k}"`)
      .join(', ')}.`,
  );

  const opponentMap = new Map(opponents.map((p) => [p.heroId as string, p.id]));
  return {
    text: lines.join('\n'),
    menu: { hand: view.you.hand, opponents: opponentMap, guards, discard, catalog },
    schema: {
      type: 'object',
      properties,
      required: Object.keys(properties),
    },
  };
}
