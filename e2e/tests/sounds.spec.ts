import { expect, test, type Page } from '@playwright/test';
import {
  gatherInRoom,
  newPlayer,
  pageErrors,
  pickHeroAndReady,
  playUntilFinished,
} from './helpers.js';

/** Counts audio sources the page starts, and remembers the audio context. */
async function listenForSound(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { soundsStarted: number; audioContexts: AudioContext[] };
    w.soundsStarted = 0;
    w.audioContexts = [];
    const start = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function (...args) {
      w.soundsStarted++;
      return start.apply(this, args);
    };
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        w.audioContexts.push(this);
      }
    };
  });
}
const soundsStarted = (page: Page) =>
  page.evaluate(() => (window as unknown as { soundsStarted: number }).soundsStarted);
const audioStates = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { audioContexts: AudioContext[] }).audioContexts.map((c) => c.state),
  );

test('sound plays during a match, and the speaker button silences it', async ({ browser }) => {
  const [ana, ben] = [await newPlayer(browser), await newPlayer(browser)];
  for (const page of [ana, ben]) await listenForSound(page);
  await gatherInRoom([
    [ana, 'Ana'],
    [ben, 'Ben'],
  ]);

  // Ben turns sound off in the lobby; the choice survives a reload.
  await ben.getByRole('button', { name: 'Turn sound off' }).click();
  await ben.reload();
  await expect(ben.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await pickHeroAndReady(ana, /Brakka Ironhide/);
  await pickHeroAndReady(ben, /Mortis Vane/);
  await ana.getByRole('button', { name: 'Start the brawl' }).click();
  await playUntilFinished([ana, ben]);
  await expect(ana.getByRole('dialog')).toBeVisible();

  // Ana heard the match on a running audio context; Ben's browser made no sound at all.
  expect(await soundsStarted(ana)).toBeGreaterThan(20);
  expect(await audioStates(ana)).toEqual(['running']);
  expect(await soundsStarted(ben)).toBe(0);
  expect(await audioStates(ben)).toEqual([]);
  for (const page of [ana, ben]) expect(pageErrors(page)).toEqual([]);
});
