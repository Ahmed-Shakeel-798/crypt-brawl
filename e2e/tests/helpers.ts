import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

/** A new player in their own browser context (separate storage = separate guest identity). */
export async function newPlayer(
  browser: Browser,
  options: BrowserContextOptions = {},
): Promise<Page> {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  (page as Page & { errors: string[] }).errors = errors;
  return page;
}

export const pageErrors = (page: Page) => (page as Page & { errors?: string[] }).errors ?? [];

export async function enterName(page: Page, name: string, url = '/'): Promise<void> {
  await page.goto(url);
  await page.getByLabel(/name\?/).fill(name);
  await page.getByRole('button', { name: /^(Enter|Join the brawl)$/ }).click();
}

/** First player creates a room; the rest join through the invite link. Returns the code. */
export async function gatherInRoom(players: Array<[Page, string]>): Promise<string> {
  const [[host, hostName], ...guests] = players as [[Page, string], ...Array<[Page, string]>];
  await enterName(host, hostName);
  await host.getByRole('button', { name: 'Create room' }).click();
  const code = (await host.getByTestId('room-code').innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{5}$/);
  await expect(host).toHaveURL(new RegExp(`room=${code}`));
  for (const [page, name] of guests) {
    await enterName(page, name, `/?room=${code}`);
    await expect(page.getByTestId('room-code')).toHaveText(code);
  }
  return code;
}

export async function pickHeroAndReady(page: Page, hero: RegExp): Promise<void> {
  await page.getByRole('button', { name: hero }).click();
  await page.getByRole('button', { name: "I'm ready" }).click();
  await expect(page.getByRole('button', { name: 'Not ready' })).toBeVisible();
}

const turnStatus = (page: Page) => page.getByRole('status').filter({ hasText: /turn|Match over/ });

/**
 * Plays the match out through the UI: whoever's turn it is selects a card, taps opponents
 * until the card has its targets, then presses Play. Returns the number of cards played.
 */
export async function playUntilFinished(pages: Page[], maxPlays = 400): Promise<number> {
  let plays = 0;
  while (plays < maxPlays) {
    if (await pages[0]!.getByRole('dialog', { name: /wins|You win/ }).isVisible()) return plays;
    let acted = false;
    for (const page of pages) {
      const status = await turnStatus(page)
        .innerText()
        .catch(() => '');
      if (!status.startsWith('Your turn')) continue;
      const cards = page.getByRole('button', { name: /^Select / });
      const count = await cards.count();
      if (count === 0) continue;
      await cards.nth(plays % count).click();
      const bar = page.getByTestId('draft-bar');
      await expect(bar).toBeVisible();
      for (let hit = 0; hit < 4; hit++) {
        const targets = page.getByRole('button', { name: /^Target / });
        const n = await targets.count();
        if (n === 0) break;
        await targets.nth((plays + hit) % n).click();
      }
      const play = bar.getByRole('button', { name: /^Play / });
      await expect(play).toBeEnabled();
      await play.click();
      await expect(bar).toBeHidden();
      plays++;
      acted = true;
      break;
    }
    if (!acted) await pages[0]!.waitForTimeout(100);
  }
  throw new Error(`Match did not finish in ${maxPlays} plays`);
}

/** Card names in a player's hand, in order. */
export async function handOf(page: Page): Promise<string[]> {
  const cards = page.getByRole('list', { name: 'Your hand' }).getByRole('button');
  return (await cards.allInnerTexts()).map((t) => t.split('\n')[0]!.trim());
}
