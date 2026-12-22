import {
  seedRng,
  viewFor,
  type Catalog,
  type GameAction,
  type GameState,
  type PlayerId,
} from '@crypt-brawl/engine';
import { randomAction } from '@crypt-brawl/simulator';
import { parseMove } from './move.js';
import { OllamaError, type ChatBackend, type ChatMessage } from './ollama.js';
import { buildSystemPrompt, buildTurnPrompt } from './prompt.js';

/** Everything recorded about how one move was chosen. */
export interface MoveTrace {
  /** The card played, by name. */
  card: string;
  /** The model's own one-sentence explanation. */
  reasoning: string;
  /** Model calls it took to get a legal move (1 = right first time). */
  attempts: number;
  /** True if the model never gave a legal move and a random one was played instead. */
  fallback: boolean;
  /** Tiny fixes made to an otherwise legal answer. */
  repairs: string[];
  /** What was wrong with each rejected answer. */
  errors: string[];
  latencyMs: number;
  promptTokens: number;
  outputTokens: number;
}

export interface MoveContext {
  state: GameState;
  catalog: Catalog;
  playerId: PlayerId;
  /** Plain-English lines about what happened since this player last acted. */
  recent: readonly string[];
  /** Same seed and sequence number give the same sampling seed. */
  matchSeed: string;
  seq: number;
}

export interface Player {
  /** Shown in logs and summaries, e.g. the model name. */
  label: string;
  choose(context: MoveContext): Promise<{ action: GameAction; trace: MoveTrace }>;
}

export interface OllamaPlayerOptions {
  model: string;
  backend: ChatBackend;
  temperature?: number;
  /** Extra tries after an illegal answer, each one told what was wrong. */
  maxRetries?: number;
  numCtx?: number;
}

function playedCardName(ctx: MoveContext, action: GameAction): string {
  if (action.type !== 'PLAY_CARD') return '';
  const hand = ctx.state.players.find((p) => p.id === ctx.playerId)?.hand ?? [];
  const card = hand.find((c) => c.uid === action.cardUid);
  return card ? (ctx.catalog.cards[card.cardId]?.name ?? '') : '';
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function createOllamaPlayer(options: OllamaPlayerOptions): Player {
  const { model, backend, temperature = 0.6, maxRetries = 2, numCtx = 8192 } = options;
  const system = buildSystemPrompt();

  return {
    label: model,
    async choose(ctx) {
      const view = viewFor(ctx.state, ctx.playerId);
      const turn = buildTurnPrompt(view, ctx.recent, ctx.catalog);
      const messages: ChatMessage[] = [
        { role: 'system', content: system },
        { role: 'user', content: turn.text },
      ];
      const trace: MoveTrace = {
        card: '',
        reasoning: '',
        attempts: 0,
        fallback: false,
        repairs: [],
        errors: [],
        latencyMs: 0,
        promptTokens: 0,
        outputTokens: 0,
      };
      const started = Date.now();

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        trace.attempts++;
        let content: string;
        try {
          const reply = await backend.chat({
            model,
            messages,
            format: turn.schema,
            temperature,
            numCtx,
            numPredict: 400,
            seed: hashSeed(`${ctx.matchSeed}:${ctx.seq}:${attempt}`),
          });
          content = reply.content;
          trace.promptTokens += reply.promptTokens;
          trace.outputTokens += reply.outputTokens;
        } catch (error) {
          if (error instanceof OllamaError) {
            trace.errors.push(error.message);
            continue;
          }
          throw error; // Ollama is unreachable: let the run stop.
        }

        const parsed = parseMove(content, turn.menu, ctx.state, ctx.playerId);
        if (parsed.ok) {
          trace.card = parsed.card;
          trace.reasoning = parsed.reasoning;
          trace.repairs = parsed.repairs;
          trace.latencyMs = Date.now() - started;
          return { action: parsed.action, trace };
        }
        trace.errors.push(parsed.message);
        messages.push(
          { role: 'assistant', content },
          {
            role: 'user',
            content: `That move is not allowed: ${parsed.message}\nAnswer again with ONE valid JSON object.`,
          },
        );
      }

      // The model could not produce a legal move: play a random one so the match goes on.
      const action = randomAction(
        ctx.state,
        ctx.catalog,
        ctx.playerId,
        seedRng(`fallback:${ctx.matchSeed}:${ctx.seq}`),
      );
      trace.fallback = true;
      trace.card = playedCardName(ctx, action);
      trace.latencyMs = Date.now() - started;
      return { action, trace };
    },
  };
}

/** A player that picks random legal moves. Handy for smoke tests without Ollama. */
export function createRandomPlayer(label = 'random'): Player {
  return {
    label,
    async choose(ctx) {
      const action = randomAction(
        ctx.state,
        ctx.catalog,
        ctx.playerId,
        seedRng(`random:${ctx.matchSeed}:${ctx.seq}`),
      );
      return {
        action,
        trace: {
          card: playedCardName(ctx, action),
          reasoning: '',
          attempts: 1,
          fallback: false,
          repairs: [],
          errors: [],
          latencyMs: 0,
          promptTokens: 0,
          outputTokens: 0,
        },
      };
    },
  };
}
