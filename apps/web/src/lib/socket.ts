import type {
  ClientToServerEvents,
  CommandName,
  CommandPayload,
  CommandResults,
  Result,
  ServerToClientEvents,
} from '@crypt-brawl/shared';
import { io, type Socket } from 'socket.io-client';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameSocket | null = null;

/**
 * The single connection to the game server. In development Vite proxies `/socket.io` to the
 * server; in production set VITE_SERVER_URL if the server lives on another origin.
 */
export function getSocket(): GameSocket {
  if (!socket) {
    const url = import.meta.env['VITE_SERVER_URL'] as string | undefined;
    socket = url ? io(url) : io();
  }
  return socket;
}

/** Sends a command and resolves with the server's acknowledgement (or a timeout error). */
export async function call<C extends CommandName>(
  name: C,
  payload: CommandPayload<C>,
): Promise<Result<CommandResults[C]>> {
  const untyped = getSocket() as unknown as {
    timeout(ms: number): { emitWithAck(event: string, payload: unknown): Promise<unknown> };
  };
  try {
    return (await untyped.timeout(8_000).emitWithAck(name, payload)) as Result<CommandResults[C]>;
  } catch {
    return {
      ok: false,
      error: { code: 'SERVER_ERROR', message: 'The server did not answer. Check your connection.' },
    };
  }
}
