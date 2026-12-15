import { expect, test } from '@playwright/test';
import { enterName, gatherInRoom, newPlayer } from './helpers.js';

test('explains bad names and unknown room codes', async ({ browser }) => {
  const page = await newPlayer(browser);
  await page.goto('/');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByText('Enter a name')).toBeVisible();

  await page.getByLabel(/name\?/).fill('Ana');
  await page.getByRole('button', { name: 'Enter' }).click();
  await page.getByLabel(/Join a friend/).fill('ZZZZZ');
  await page.getByRole('button', { name: 'Join room' }).click();
  await expect(page.getByRole('alert')).toContainText('No room with that code');
});

test('a fifth player is told the room is full', async ({ browser }) => {
  const players = await Promise.all([1, 2, 3, 4].map(() => newPlayer(browser)));
  const code = await gatherInRoom(players.map((p, i) => [p, `P${i + 1}`]));
  const fifth = await newPlayer(browser);
  await enterName(fifth, 'P5', `/?room=${code}`);
  await expect(fifth.getByRole('alert')).toContainText('That room is full');
  await expect(fifth.getByRole('button', { name: 'Create room' })).toBeVisible();
});

test('the host cannot start until everyone is ready', async ({ browser }) => {
  const [ana, ben] = await Promise.all([newPlayer(browser), newPlayer(browser)]);
  await gatherInRoom([
    [ana!, 'Ana'],
    [ben!, 'Ben'],
  ]);
  const start = ana!.getByRole('button', { name: 'Start the brawl' });
  await expect(start).toBeDisabled();
  await ana!.getByRole('button', { name: /Brakka/ }).click();
  await expect(ben!.getByRole('button', { name: /Brakka/ })).toBeDisabled(); // taken
  await ana!.getByRole('button', { name: "I'm ready" }).click();
  await expect(start).toBeDisabled();
  await ben!.getByRole('button', { name: /Sella/ }).click();
  await ben!.getByRole('button', { name: "I'm ready" }).click();
  await expect(start).toBeEnabled();
});
