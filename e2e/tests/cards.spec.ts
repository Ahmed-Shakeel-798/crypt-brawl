import { expect, test } from '@playwright/test';
import { gatherInRoom, newPlayer, pickHeroAndReady } from './helpers.js';

/**
 * Every card must fit its name, symbols and rules text at every size it is shown:
 * a phone hand (96 px), a desktop hand (128 px), the gallery (224 px) and the zoom (360 px).
 * Cards are resized in place; the layout follows each card's own width.
 */
for (const width of [96, 128, 224, 360]) {
  test(`all 44 cards fit at ${width} px wide`, async ({ page }) => {
    await page.goto('/?cards');
    await expect(page.getByRole('heading', { name: 'All cards' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const problems = await page.evaluate((w) => {
      const cards = [...document.querySelectorAll<HTMLElement>('main .cb-card')];
      for (const card of cards) card.style.width = `${w}px`;
      return {
        count: cards.length,
        overflowing: cards.flatMap((card) => {
          const name = card.querySelector<HTMLElement>('.cb-name')!;
          const text = card.querySelector<HTMLElement>('.cb-text')!;
          const badges = card.querySelector<HTMLElement>('.cb-badges')!;
          const issues: string[] = [];
          // A name may wrap or be clamped on small cards, never spill out of its plate.
          if (name.scrollHeight > name.clientHeight + 1) issues.push('name too tall');
          if (w > 150 && name.scrollWidth > name.clientWidth + 1) issues.push('name cut off');
          if (text.scrollHeight > text.clientHeight + 1) issues.push('rules text overflows');
          const t = text.getBoundingClientRect();
          const b = badges.getBoundingClientRect();
          if (b.left < t.left - 1 || b.right > t.right + 1) issues.push('badges too wide');
          return issues.map((issue) => `${name.textContent}: ${issue}`);
        }),
      };
    }, width);
    expect(problems.count).toBe(44);
    expect(problems.overflowing).toEqual([]);
  });
}

test('any card can be read full size: tap in the gallery, Escape closes', async ({ page }) => {
  await page.goto('/?cards');
  await page.getByRole('button', { name: 'Read Life Leech' }).click();
  const dialog = page.getByRole('dialog', { name: 'Life Leech' });
  await expect(dialog).toContainText('Deal 2 damage to one opponent. Then heal as much HP');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('in a match: press and hold or right-click reads a card, a tap still plays it', async ({
  browser,
}) => {
  const [ana, ben] = await Promise.all([newPlayer(browser), newPlayer(browser)]);
  await gatherInRoom([
    [ana!, 'Ana'],
    [ben!, 'Ben'],
  ]);
  await pickHeroAndReady(ana!, /Brakka Ironhide/);
  await pickHeroAndReady(ben!, /Ryn Quickwind/);
  await ana!.getByRole('button', { name: 'Start the brawl' }).click();
  for (const p of [ana!, ben!])
    await expect(p.getByRole('list', { name: 'Your hand' })).toBeVisible();

  // Whoever is waiting can still read their cards.
  const waiting = (await ana!.getByText(/^Your turn/).count()) ? ben! : ana!;
  const card = waiting.getByRole('list', { name: 'Your hand' }).getByRole('button').first();
  const name = (await card.getAttribute('aria-label'))!.replace(/^Select /, '');

  // Press and hold.
  const box = (await card.boundingBox())!;
  await waiting.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await waiting.mouse.down();
  await waiting.waitForTimeout(700);
  await waiting.mouse.up();
  await expect(waiting.getByRole('dialog', { name })).toBeVisible();
  await waiting.getByRole('button', { name: 'Close' }).click();
  await expect(waiting.getByRole('dialog')).toBeHidden();

  // Right-click (with the mouse at the card: Playwright's click() refuses aria-disabled
  // elements, but a real player can right-click a dimmed card to read it).
  await waiting.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await expect(waiting.getByRole('dialog', { name })).toBeVisible();
  await waiting.keyboard.press('Escape');

  // The active player's tap still selects the card for playing.
  const active = waiting === ana ? ben! : ana!;
  await active.getByRole('list', { name: 'Your hand' }).getByRole('button').first().click();
  await expect(active.getByTestId('draft-bar')).toBeVisible();
  await expect(active.getByRole('dialog')).toBeHidden();
});
