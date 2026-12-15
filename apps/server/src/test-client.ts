/** Socket.IO test client used by the gateway integration tests. */
import {
  cardNeeds,
  randomInt,
  seedRng,
  type GameEvent,
  type GameView,
  type PlayChoices,
  type RngState,
} from '@crypt-brawl/engine';
import { CATALOG } from '@crypt-brawl/game-data';
import {
  ClientEvents,
  ServerEvents,
  type ClientToServerEvents,
  type CommandName,
  type CommandPayload,
  type CommandResults,
  type Result,
  type RoomView,
  type ServerToClientEvents,
} from '@crypt-brawl/shared';
import { io, type Socket } from 'socket.io-client';

export class TestClient {
  playerId = '';
  token = '';
  room: RoomView | null = null;
  game: GameView | null = null;
  readonly gameStates: GameView[] = [];
  readonly events: GameEvent[] = [];
  private waiters: Array<() => void> = [];

  private constructor(readonly socket: Socket<ServerToClientEvents, ClientToServerEvents>) {
    socket.on(ServerEvents.roomState, (room) => this.update(() => (this.room = room)));
    socket.on(ServerEvents.gameState, (view) =>
      this.update(() => {
        this.game = view;
        this.gameStates.push(view);
      }),
    );
    socket.on(ServerEvents.gameEvents, ({ events }) =>
      this.update(() => this.events.push(...events)),
    );
  }

  static async connect(url: string): Promise<TestClient> {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    const client = new TestClient(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return client;
  }

  /** Connects and creates a session in one step. */
  static async join(url: string, displayName: string): Promise<TestClient> {
    const client = await TestClient.connect(url);
    const result = await client.call(ClientEvents.createSession, { displayName });
    if (!result.ok) throw new Error(result.error.message);
    client.playerId = result.session.playerId;
    client.token = result.token;
    return client;
  }

  call<C extends CommandName>(
    name: C,
    payload: CommandPayload<C>,
  ): Promise<Result<CommandResults[C]>> {
    // The typed overloads don't survive the generic, so go through an untyped emit.
    const socket = this.socket as unknown as {
      timeout(ms: number): { emitWithAck(event: string, payload: unknown): Promise<unknown> };
    };
    return socket.timeout(2_000).emitWithAck(name, payload) as Promise<Result<CommandResults[C]>>;
  }

  async ok<C extends CommandName>(name: C, payload: CommandPayload<C>): Promise<CommandResults[C]> {
    const result = await this.call(name, payload);
    if (!result.ok) throw new Error(`${name}: ${result.error.code} ${result.error.message}`);
    return result;
  }

  /** Resolves once `predicate` is true, re-checking after every message received. */
  waitFor(predicate: () => boolean, what = 'condition', timeoutMs = 3_000): Promise<void> {
    if (predicate()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== check);
        reject(new Error(`Timed out waiting for ${what}`));
      }, timeoutMs);
      const check = () => {
        if (!predicate()) return;
        clearTimeout(timer);
        this.waiters = this.waiters.filter((w) => w !== check);
        resolve();
      };
      this.waiters.push(check);
    });
  }

  close(): void {
    this.socket.disconnect();
  }

  private update(apply: () => void): void {
    apply();
    for (const waiter of [...this.waiters]) waiter();
  }
}

/** Picks a random legal play from what this player can see (their GameView). */
export function chooseRandomPlay(view: GameView, rng: RngState = seedRng('client-bot')) {
  const hand = view.you?.hand ?? [];
  const card = hand[randomInt(rng, hand.length)]!;
  const needs = cardNeeds(CATALOG.cards[card.cardId]!);
  const opponents = view.players.filter((p) => !p.knockedOut && p.id !== view.you!.id);
  const pick = <T>(items: T[]) => items[randomInt(rng, items.length)]!;
  const choices: PlayChoices = {};
  if (needs.target) choices.target = pick(opponents).id;
  if (needs.hits > 0)
    choices.hitTargets = Array.from({ length: needs.hits }, () => pick(opponents).id);
  return { cardUid: card.uid, choices };
}
