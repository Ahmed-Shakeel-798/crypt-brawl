import { expect, test, type Browser } from '@playwright/test';
import { FORFEIT_TIMEOUT_MS } from '../playwright.config.js';
import { gatherInRoom, handOf, newPlayer, pageErrors, pickHeroAndReady } from './helpers.js';

async function startTwoPlayerMatch(browser: Browser) {
  const ana = await newPlayer(browser);
  const ben = await newPlayer(browser);
  await gatherInRoom([
    [ana, 'Ana'],
    [ben, 'Ben'],
  ]);
  await pickHeroAndReady(ana, /Ryn Quickwind/);
  await pickHeroAndReady(ben, /Mortis Vane/);
  await ana.getByRole('button', { name: 'Start the brawl' }).click();
  await expect(ben.getByRole('list', { name: 'Your hand' })).toBeVisible();
  return { ana, ben };
}

test('refreshing or reopening the tab puts you back in your match', async ({ browser }) => {
  const { ana, ben } = await startTwoPlayerMatch(browser);
  const hand = await handOf(ben);
  expect(hand.length).toBeGreaterThanOrEqual(3);

  await ben.reload();
  await expect(ben.getByRole('list', { name: 'Your hand' })).toBeVisible();
  expect(await handOf(ben)).toEqual(hand);

  const context = ben.context();
  await ben.close();
  await expect(ana.getByText('Reconnecting…')).toBeVisible();

  const again = await context.newPage();
  await again.goto('/'); // no room in the link: the saved session finds it
  await expect(again.getByRole('list', { name: 'Your hand' })).toBeVisible();
  expect(await handOf(again)).toEqual(hand);
  await expect(ana.getByText('Reconnecting…')).toBeHidden();
  expect(pageErrors(ana)).toEqual([]);
});

test('a player who stays away forfeits and the other player wins', async ({ browser }) => {
  const { ana, ben } = await startTwoPlayerMatch(browser);
  await ben.context().close();
  await expect(ana.getByText('Reconnecting…')).toBeVisible();
  const dialog = ana.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: FORFEIT_TIMEOUT_MS + 10_000 });
  await expect(dialog).toContainText('You win!');
  await expect(ana.getByText('Ben disconnected and forfeited.').first()).toBeAttached();
});

test('leaving mid-match is a forfeit after confirming', async ({ browser }) => {
  const { ana, ben } = await startTwoPlayerMatch(browser);
  ben.once('dialog', (d) => void d.accept());
  await ben.getByRole('button', { name: 'Leave' }).click();
  await expect(ben.getByRole('button', { name: 'Create room' })).toBeVisible();
  await expect(ana.getByRole('dialog')).toContainText('You win!');
});
