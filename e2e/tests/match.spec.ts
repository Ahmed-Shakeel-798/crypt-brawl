import { devices, expect, test } from '@playwright/test';
import {
  gatherInRoom,
  newPlayer,
  pageErrors,
  pickHeroAndReady,
  playUntilFinished,
} from './helpers.js';

const HEROES = [/Brakka Ironhide/, /Sella Cinderveil/, /Mortis Vane/, /Ryn Quickwind/];
const NAMES = ['Ana', 'Ben', 'Cy', 'Di'];

for (const count of [2, 3, 4]) {
  test(`${count} players play a full match in the browser, then a rematch`, async ({ browser }) => {
    // The last player is on a phone-sized screen.
    const pages = await Promise.all(
      NAMES.slice(0, count).map((_, i) =>
        newPlayer(browser, i === count - 1 ? devices['iPhone 13'] : {}),
      ),
    );
    await gatherInRoom(pages.map((p, i) => [p, NAMES[i]!]));
    for (const [i, page] of pages.entries()) await pickHeroAndReady(page, HEROES[i]!);

    const host = pages[0]!;
    await host.getByRole('button', { name: 'Start the brawl' }).click();
    for (const page of pages)
      await expect(page.getByRole('list', { name: 'Your hand' })).toBeVisible();

    const plays = await playUntilFinished(pages);
    expect(plays).toBeGreaterThan(5);

    // Everyone sees the same winner.
    const results = await Promise.all(
      pages.map(async (page) => {
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        return dialog.innerText();
      }),
    );
    const winnerLines = results.filter((r) => r.includes('You win!'));
    expect(winnerLines).toHaveLength(1);

    // Rematch: back to the lobby with everyone still seated and not ready.
    await host.getByRole('button', { name: /Back to lobby/ }).click();
    for (const page of pages) {
      await expect(page.getByText(`Players (${count}/4)`)).toBeVisible();
      await expect(page.getByRole('button', { name: "I'm ready" })).toBeVisible();
    }
    for (const page of pages) expect(pageErrors(page)).toEqual([]);
  });
}
