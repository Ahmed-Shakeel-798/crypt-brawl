import { HelloPayloadSchema, PROTOCOL_VERSION, ServerEvents } from '@crypt-brawl/shared';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

export type ConnectionStatus =
  | { state: 'connecting' }
  | { state: 'connected'; protocolVersion: number }
  | { state: 'incompatible'; protocolVersion: number }
  | { state: 'offline' };

/** Connects to the game server (same origin) and reports whether it answered. */
export function useServerConnection(): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>({ state: 'connecting' });

  useEffect(() => {
    const socket = io();
    socket.on(ServerEvents.hello, (payload: unknown) => {
      const hello = HelloPayloadSchema.safeParse(payload);
      if (!hello.success) return;
      const { protocolVersion } = hello.data;
      setStatus(
        protocolVersion === PROTOCOL_VERSION
          ? { state: 'connected', protocolVersion }
          : { state: 'incompatible', protocolVersion },
      );
    });
    socket.on('connect_error', () => setStatus({ state: 'offline' }));
    socket.on('disconnect', () => setStatus({ state: 'offline' }));
    return () => {
      socket.disconnect();
    };
  }, []);

  return status;
}
