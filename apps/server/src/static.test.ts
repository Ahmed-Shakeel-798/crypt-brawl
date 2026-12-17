import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from './app.js';
import { loadConfig } from './config.js';

let app: App | undefined;
afterEach(async () => {
  await app?.http.close();
  app = undefined;
});

function fakeWebBuild(): string {
  const dir = mkdtempSync(join(tmpdir(), 'web-dist-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Crypt Brawl</title>');
  writeFileSync(join(dir, 'assets', 'index-abc123.js'), 'console.log(1)');
  return dir;
}

describe('serving the web app', () => {
  it('serves index.html fresh and hashed assets cached for good', async () => {
    app = await buildApp(loadConfig({ LOG_LEVEL: 'silent', WEB_DIST: fakeWebBuild() }));
    const page = await app.http.inject('/?room=ABCDE');
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('Crypt Brawl');
    expect(page.headers['cache-control']).toBe('no-cache');

    const asset = await app.http.inject('/assets/index-abc123.js');
    expect(asset.statusCode).toBe(200);
    expect(asset.headers['cache-control']).toContain('immutable');

    expect((await app.http.inject('/health')).json()).toMatchObject({ status: 'ok' });
  });

  it('refuses to start with a folder that is not a web build', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'empty-'));
    await expect(buildApp(loadConfig({ LOG_LEVEL: 'silent', WEB_DIST: empty }))).rejects.toThrow(
      /WEB_DIST has no index.html/,
    );
  });

  it('serves no web app when WEB_DIST is not set', async () => {
    app = await buildApp(loadConfig({ LOG_LEVEL: 'silent' }));
    expect((await app.http.inject('/')).statusCode).toBe(404);
  });
});
