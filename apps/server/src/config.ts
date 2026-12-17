import { RULES } from '@crypt-brawl/engine';
import { z } from 'zod';

const ms = (fallback: number) => z.coerce.number().int().min(0).default(fallback);

const ConfigSchema = z.object({
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3001),
  /** Comma-separated list of browser origins allowed to connect. */
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Folder with the built web app (apps/web/dist) to serve from this server. Optional. */
  WEB_DIST: z.string().optional(),
  /** PostgreSQL connection string. Optional: without it, finished matches are not stored. */
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL must start with postgres:// or postgresql://')
    .optional(),
  /** R-9.3: how long a disconnected player has to come back during a match. */
  FORFEIT_TIMEOUT_MS: ms(RULES.forfeitTimeoutMs),
  /** How long a disconnected player keeps their seat in a lobby. */
  LOBBY_TIMEOUT_MS: ms(60_000),
  /** Rooms with nobody connected are deleted after this long. */
  ROOM_IDLE_MS: ms(10 * 60_000),
  /** Guest sessions not used for this long are deleted. */
  SESSION_TTL_MS: ms(24 * 60 * 60_000),
  /** How often idle rooms and sessions are swept. */
  SWEEP_INTERVAL_MS: ms(60_000),
  /** Per-connection rate limit: sustained commands per second, and burst size. */
  RATE_LIMIT_PER_SECOND: z.coerce.number().positive().default(10),
  RATE_LIMIT_BURST: z.coerce.number().int().positive().default(20),
});

export type Config = z.infer<typeof ConfigSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return ConfigSchema.parse(env);
}
