import { HealthResponseSchema, PROTOCOL_VERSION, ServerEvents } from '@crypt-brawl/shared';
import type { AddressInfo } from 'node:net';
import { io as connect } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from './app.js';
import { loadConfig } from './config.js';

const testConfig = loadConfig({ PORT: '0', HOST: '127.0.0.1', LOG_LEVEL: 'silent' });

let app: App | undefined;
afterEach(async () => {
  await app?.http.close();
  app = undefined;
});

describe('GET /health', () => {
  it('reports ok with the protocol version', async () => {
    app = await buildApp(testConfig);
    const response = await app.http.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    const body = HealthResponseSchema.parse(response.json());
    expect(body.protocolVersion).toBe(PROTOCOL_VERSION);
  });
});

describe('socket connection', () => {
  it('greets a new client with the protocol version', async () => {
    app = await buildApp(testConfig);
    await app.http.listen({ host: testConfig.HOST, port: 0 });
    const { port } = app.http.server.address() as AddressInfo;

    const client = connect(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
    try {
      const hello = await new Promise<unknown>((resolve, reject) => {
        client.once(ServerEvents.hello, resolve);
        client.once('connect_error', reject);
      });
      expect(hello).toEqual({ protocolVersion: PROTOCOL_VERSION });
    } finally {
      client.disconnect();
    }
  });
});

describe('loadConfig', () => {
  it('applies defaults and splits CORS origins', () => {
    const config = loadConfig({ CORS_ORIGINS: 'http://a.test, http://b.test' });
    expect(config.PORT).toBe(3001);
    expect(config.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('rejects an invalid port', () => {
    expect(() => loadConfig({ PORT: 'not-a-port' })).toThrow();
  });
});
