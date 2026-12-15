import { describe, expect, it } from 'vitest';
import {
  ClientEvents,
  CommandSchemas,
  HealthResponseSchema,
  HelloPayloadSchema,
  PROTOCOL_VERSION,
} from './index.js';

describe('protocol schemas', () => {
  it('accepts a valid health response', () => {
    const value = {
      status: 'ok',
      protocolVersion: PROTOCOL_VERSION,
      uptimeSeconds: 1.5,
      database: 'ok',
    };
    expect(HealthResponseSchema.parse(value)).toEqual(value);
  });

  it('rejects a malformed health response or hello', () => {
    expect(HealthResponseSchema.safeParse({ status: 'down' }).success).toBe(false);
    expect(HelloPayloadSchema.safeParse({}).success).toBe(false);
  });

  it('defines a schema for every client command', () => {
    expect(Object.keys(CommandSchemas).sort()).toEqual(Object.values(ClientEvents).sort());
  });
});

describe('display names', () => {
  const parse = (displayName: unknown) =>
    CommandSchemas[ClientEvents.createSession].safeParse({ displayName });

  it('trims and accepts normal names, including non-Latin ones', () => {
    expect(parse('  Ahmed  ').data).toEqual({ displayName: 'Ahmed' });
    expect(parse('Ryn 🗡️').success).toBe(true);
    expect(parse('أحمد').success).toBe(true);
  });

  it.each([
    ['', 'empty'],
    ['   ', 'blank'],
    ['x'.repeat(21), 'too long'],
    ['a\u0000b', 'control char'],
    [42, 'not a string'],
  ])('rejects %j (%s)', (name, _why) => expect(parse(name).success).toBe(false));
});

describe('room codes', () => {
  const parse = (roomCode: string) => CommandSchemas[ClientEvents.joinRoom].safeParse({ roomCode });

  it('normalises case and whitespace', () => {
    expect(parse(' ab3cd ').data).toEqual({ roomCode: 'AB3CD' });
  });

  it('rejects look-alike characters and wrong lengths', () => {
    expect(parse('AB0CD').success).toBe(false); // 0 is not in the alphabet
    expect(parse('ABCD').success).toBe(false);
  });
});

describe('strict payloads', () => {
  it('rejects unknown keys', () => {
    expect(CommandSchemas[ClientEvents.createRoom].safeParse({ hack: true }).success).toBe(false);
    expect(
      CommandSchemas[ClientEvents.playCard].safeParse({ cardUid: 'c1', choices: { hp: 99 } })
        .success,
    ).toBe(false);
  });
});
