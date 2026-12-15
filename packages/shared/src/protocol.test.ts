import { describe, expect, it } from 'vitest';
import { HealthResponseSchema, HelloPayloadSchema, PROTOCOL_VERSION } from './index.js';

describe('protocol schemas', () => {
  it('accepts a valid health response', () => {
    const value = { status: 'ok', protocolVersion: PROTOCOL_VERSION, uptimeSeconds: 1.5 };
    expect(HealthResponseSchema.parse(value)).toEqual(value);
  });

  it('rejects a malformed health response', () => {
    expect(HealthResponseSchema.safeParse({ status: 'down' }).success).toBe(false);
  });

  it('rejects a hello without a protocol version', () => {
    expect(HelloPayloadSchema.safeParse({}).success).toBe(false);
  });
});
