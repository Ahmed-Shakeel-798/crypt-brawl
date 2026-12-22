import { replayMatch, viewFor, createGame, type HeroId } from '@crypt-brawl/engine';
import { CARD_LIST, CATALOG, HERO_LIST } from '@crypt-brawl/game-data';
import { parseMatchFile } from '@crypt-brawl/shared';
import { describe, expect, it } from 'vitest';
import { playLlmMatch } from './arena.js';
import { parseMove } from './move.js';
import {
  OllamaClient,
  OllamaError,
  OllamaUnavailableError,
  type ChatBackend,
  type ChatRequest,
  type ChatResult,
} from './ollama.js';
import { createOllamaPlayer, createRandomPlayer } from './players.js';
import { buildSystemPrompt, buildTurnPrompt } from './prompt.js';
import { HERO_PAIRS, planMatch } from './schedule.js';
import { summarize } from './summarize.js';

const result = (content: string): ChatResult => ({ content, promptTokens: 10, outputTokens: 5 });

/** A model that always plays the first card in its hand at the first legal target. */
const firstChoiceModel: ChatBackend = {
  async chat(request: ChatRequest) {
    const props = (
      request.format as { properties: Record<string, { enum?: unknown[]; type: string }> }
    ).properties;
    const answer: Record<string, unknown> = {
      reasoning: 'first card',
      card: props.card!.enum![0],
      target: props.target!.enum![0],
    };
    if (props.hit_targets) answer.hit_targets = [props.target!.enum![0]];
    if (props.guard) answer.guard = 'none';
    if (props.discard) answer.discard = [];
    if (props.recover) answer.recover = 'none';
    return result(JSON.stringify(answer));
  },
};

function newGame(heroes: HeroId[] = ['sella', 'brakka'], seed = 'test') {
  return createGame(
    { seed, players: heroes.map((heroId, i) => ({ id: `p${i + 1}`, heroId })) },
    CATALOG,
  ).state;
}

describe('system prompt', () => {
  const prompt = buildSystemPrompt();

  it('names every hero and every card, so the models know the whole game', () => {
    for (const hero of HERO_LIST) expect(prompt).toContain(hero.name);
    for (const card of CARD_LIST) expect(prompt).toContain(card.name);
  });

  it('explains the rules the models need to play legally', () => {
    for (const phrase of [
      'last hero standing',
      '10 HP',
      'MUST play exactly one card',
      'oldest guard first',
      'draw 2 cards',
      'Surge',
      'knocked out',
    ]) {
      expect(prompt.toLowerCase()).toContain(phrase.toLowerCase());
    }
  });

  it('is identical every time and small enough for the default context window', () => {
    expect(buildSystemPrompt()).toBe(prompt);
    expect(prompt.length).toBeLessThan(14_000); // about 4k tokens of the 8k window
  });
});

describe('turn prompt', () => {
  it('lists the hand by number and the opponents by hero id, and hides their hands', () => {
    const state = newGame();
    const view = viewFor(state, state.activePlayerId);
    const { text, menu, schema } = buildTurnPrompt(view, ['Brakka played Iron Wall.']);
    const me = state.players.find((p) => p.id === state.activePlayerId)!;
    expect(text).toContain('1. ');
    for (const card of me.hand) expect(text).toContain(CATALOG.cards[card.cardId]!.name);
    expect(text).toContain('Brakka played Iron Wall.');
    expect([...menu.opponents.keys()]).toEqual(
      state.players.filter((p) => p.id !== me.id).map((p) => p.heroId),
    );
    expect(JSON.stringify(schema)).toContain('"enum":[1,2,3]');
    const opponent = state.players.find((p) => p.id !== me.id)!;
    for (const card of opponent.hand) {
      // Only visible if the same card is also in my own hand.
      if (!me.hand.some((c) => c.cardId === card.cardId)) {
        expect(text).not.toContain(CATALOG.cards[card.cardId]!.name);
      }
    }
  });
});

describe('parseMove', () => {
  const state = newGame();
  const me = state.activePlayerId;
  const view = viewFor(state, me);
  const { menu } = buildTurnPrompt(view, []);
  const opponent = [...menu.opponents.keys()][0]!;

  it('accepts a legal move', () => {
    const parsed = parseMove(
      JSON.stringify({ reasoning: 'ok', card: 1, target: opponent }),
      menu,
      state,
      me,
    );
    expect(parsed.ok).toBe(true);
  });

  it('accepts JSON wrapped in a code fence and numbers written as text', () => {
    const raw =
      '```json\n' + JSON.stringify({ card: '2', target: opponent.toUpperCase() }) + '\n```';
    expect(parseMove(raw, menu, state, me).ok).toBe(true);
  });

  it('rejects garbage and a card that is not in hand, with a reason', () => {
    for (const raw of ['hello', '[]', JSON.stringify({ card: 9, target: opponent })]) {
      const parsed = parseMove(raw, menu, state, me);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.message.length).toBeGreaterThan(10);
    }
  });

  it('rejects a made-up opponent when the card needs a target', () => {
    const index = menu.hand.findIndex((c) => needsTarget(c.cardId));
    if (index < 0) return; // this seed's opening hand has no attack
    const parsed = parseMove(
      JSON.stringify({ card: index + 1, target: 'nobody' }),
      menu,
      state,
      me,
    );
    expect(parsed).toMatchObject({ ok: false });
    expect(parsed.ok ? '' : parsed.message).toContain(opponent);
  });
});

function needsTarget(cardId: string): boolean {
  const def = CATALOG.cards[cardId]!;
  return def.effects.some((e) => ['STRIKE', 'LEECH', 'GUARD_SLAM'].includes(e.type));
}

describe('ollama player', () => {
  it('retries with the rejection reason, then plays the legal move', async () => {
    const seen: ChatRequest[] = [];
    let calls = 0;
    const backend: ChatBackend = {
      async chat(request) {
        seen.push(structuredClone(request));
        calls++;
        return calls === 1 ? result('I will attack!') : firstChoiceModel.chat(request);
      },
    };
    const state = newGame();
    const player = createOllamaPlayer({ model: 'fake', backend });
    const { action, trace } = await player.choose({
      state,
      catalog: CATALOG,
      playerId: state.activePlayerId,
      recent: [],
      matchSeed: 's',
      seq: 1,
    });
    expect(action.type).toBe('PLAY_CARD');
    expect(trace).toMatchObject({ attempts: 2, fallback: false });
    expect(trace.errors[0]).toContain('not a JSON object');
    // The retry shows the model its bad answer and the reason.
    expect(seen[1]!.messages.at(-1)!.content).toContain('not allowed');
    // Both calls carry the full rules as the system prompt.
    expect(seen[0]!.messages[0]!.content).toBe(buildSystemPrompt());
  });

  it('falls back to a random legal move when the model never answers properly', async () => {
    const backend: ChatBackend = { chat: async () => result('nonsense') };
    const state = newGame();
    const player = createOllamaPlayer({ model: 'fake', backend, maxRetries: 1 });
    const { action, trace } = await player.choose({
      state,
      catalog: CATALOG,
      playerId: state.activePlayerId,
      recent: [],
      matchSeed: 's',
      seq: 1,
    });
    expect(trace).toMatchObject({ attempts: 2, fallback: true });
    expect(action.type).toBe('PLAY_CARD');
  });

  it('counts a timeout as a failed try but stops the run when Ollama is unreachable', async () => {
    const state = newGame();
    const context = {
      state,
      catalog: CATALOG,
      playerId: state.activePlayerId,
      recent: [],
      matchSeed: 's',
      seq: 1,
    };
    const slow = createOllamaPlayer({
      model: 'fake',
      maxRetries: 0,
      backend: {
        chat: async () => {
          throw new OllamaError('timed out');
        },
      },
    });
    expect((await slow.choose(context)).trace).toMatchObject({ fallback: true });

    const down = createOllamaPlayer({
      model: 'fake',
      backend: {
        chat: async () => {
          throw new OllamaUnavailableError('down');
        },
      },
    });
    await expect(down.choose(context)).rejects.toBeInstanceOf(OllamaUnavailableError);
  });
});

describe('OllamaClient', () => {
  it('sends the schema and options to /api/chat and reads the reply', async () => {
    let body: Record<string, unknown> = {};
    const client = new OllamaClient({
      host: 'http://example.test:1234/',
      fetch: (async (url: string, init: { body: string }) => {
        expect(url).toBe('http://example.test:1234/api/chat');
        body = JSON.parse(init.body);
        return new Response(
          JSON.stringify({
            message: { content: '{"card":1}' },
            prompt_eval_count: 7,
            eval_count: 3,
          }),
        );
      }) as unknown as typeof fetch,
    });
    const reply = await client.chat({
      model: 'llama3.2:3b',
      messages: [{ role: 'user', content: 'hi' }],
      format: { type: 'object' },
      temperature: 0.5,
      numCtx: 8192,
      numPredict: 400,
      seed: 5,
    });
    expect(reply).toEqual({ content: '{"card":1}', promptTokens: 7, outputTokens: 3 });
    expect(body).toMatchObject({
      model: 'llama3.2:3b',
      stream: false,
      format: { type: 'object' },
      options: { temperature: 0.5, num_ctx: 8192, num_predict: 400, seed: 5 },
    });
  });

  it('gives up with a clear error when nothing is listening', async () => {
    const client = new OllamaClient({
      retryDelayMs: 1,
      fetch: (async () => {
        throw new TypeError('fetch failed');
      }) as unknown as typeof fetch,
    });
    await expect(client.listModels()).rejects.toThrow(/Cannot reach Ollama/);
  });

  it('reports an HTTP error from Ollama', async () => {
    const client = new OllamaClient({
      fetch: (async () =>
        new Response('model not found', { status: 404 })) as unknown as typeof fetch,
    });
    await expect(client.listModels()).rejects.toThrow(/404/);
  });
});

describe('a full match', () => {
  it('finishes, is saved as a match file that replays exactly, and records every move', async () => {
    const players = [
      createOllamaPlayer({ model: 'fake-a', backend: firstChoiceModel }),
      createOllamaPlayer({ model: 'fake-b', backend: firstChoiceModel }),
    ];
    const out = await playLlmMatch({
      id: 'test-0001',
      seed: 'test-0001',
      heroes: ['mortis', 'ryn'],
      players,
    });
    expect(out.summary.status).toBe('finished');
    expect(out.moves).toHaveLength(out.matchFile.actions.length);
    expect(out.moves[0]).toMatchObject({ reasoning: 'first card', fallback: false });
    expect(new Set(out.moves.map((m) => m.model))).toEqual(new Set(['fake-a', 'fake-b']));

    const file = parseMatchFile(JSON.parse(JSON.stringify(out.matchFile)));
    const replay = replayMatch(
      {
        seed: file.seed,
        players: file.players.map((p) => ({ id: p.playerId, heroId: p.heroId })),
      },
      file.actions.map((a) => a.action),
      CATALOG,
    );
    expect(replay.final.winnerId).toBe(file.winnerId);
    expect(out.summary.winnerModel).toBe(out.summary.models[out.summary.winnerSeat!]);
  });

  it('abandons a match that goes on too long', async () => {
    const out = await playLlmMatch({
      id: 'long',
      seed: 'long',
      heroes: ['brakka', 'sella'],
      players: [createRandomPlayer(), createRandomPlayer()],
      maxActions: 3,
    });
    expect(out.summary).toMatchObject({ status: 'abandoned', winnerSeat: null, actions: 3 });
    expect(out.matchFile.status).toBe('abandoned');
  });

  it('shows each player what happened since their last turn', async () => {
    const seenRecent: string[][] = [];
    const spy = (label: string) => {
      const inner = createRandomPlayer(label);
      return {
        label,
        choose: async (c: Parameters<typeof inner.choose>[0]) => (
          seenRecent.push([...c.recent]),
          inner.choose(c)
        ),
      };
    };
    await playLlmMatch({
      id: 'recent',
      seed: 'recent',
      heroes: ['brakka', 'sella'],
      players: [spy('a'), spy('b')],
      maxActions: 6,
    });
    expect(seenRecent.slice(1).some((lines) => lines.length > 0)).toBe(true);
  });
});

describe('schedule and report', () => {
  it('rotates through every hero pair and swaps which model sits first', () => {
    expect(HERO_PAIRS).toHaveLength(12);
    const plans = Array.from({ length: 24 }, (_, i) => planMatch(i));
    expect(new Set(plans.map((p) => p.heroes.join('>'))).size).toBe(12);
    expect(plans.filter((p) => p.modelOrder[0] === 0)).toHaveLength(12);
    expect(planMatch(5)).toEqual(planMatch(5));
    expect(planMatch(0, ['ryn', 'sella']).heroes).toEqual(['ryn', 'sella']);
    expect(planMatch(0, ['ryn', 'sella']).modelOrder).not.toEqual(
      planMatch(1, ['ryn', 'sella']).modelOrder,
    );
  });

  it('summarizes win rates by hero, seat, first player and model', async () => {
    const rows = [];
    for (let i = 0; i < 6; i++) {
      const plan = planMatch(i);
      const out = await playLlmMatch({
        id: `r${i}`,
        seed: `r${i}`,
        heroes: plan.heroes,
        players: [createRandomPlayer('m1'), createRandomPlayer('m2')],
      });
      rows.push(out.summary);
    }
    const report = summarize(rows);
    expect(report.finished).toBe(6);
    expect(report.bySeat[0].wins + report.bySeat[1].wins).toBe(6);
    expect(Object.values(report.byHero).reduce((n, t) => n + t.wins, 0)).toBe(6);
    expect(Object.values(report.byModel).reduce((n, t) => n + t.wins, 0)).toBe(6);
    expect(report.firstPlayer.games).toBe(6);
  });
});
