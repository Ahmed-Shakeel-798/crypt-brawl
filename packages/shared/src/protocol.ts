import { z } from 'zod';

/** Bumped whenever the client/server message format changes incompatibly. */
export const PROTOCOL_VERSION = 1;

/** Server → client Socket.IO event names. Client commands are added in Phase 3. */
export const ServerEvents = {
  hello: 'server:hello',
} as const;

export const HelloPayloadSchema = z.object({
  protocolVersion: z.number().int().positive(),
});
export type HelloPayload = z.infer<typeof HelloPayloadSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  protocolVersion: z.number().int().positive(),
  uptimeSeconds: z.number().nonnegative(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

/** Typed Socket.IO maps, shared by server and client. */
export interface ServerToClientEvents {
  [ServerEvents.hello]: (payload: HelloPayload) => void;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- commands land in Phase 3
export interface ClientToServerEvents {}
