import { devices, expect, test } from '@playwright/test';

/**
 * Every card in the gallery must fit its content (name, art, symbols or rules text,
 * footer) inside the card, on desktop and on a phone. Catches long rules text or
 * layout changes that would cut text off.
 */
for (const [name, options] of [
  ['desktop', {}],
  ['phone', devices['iPhone 13']],
] as const) {
  test(`all cards fit on ${name}`, async ({ browser }) => {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.goto('/?cards');
    await expect(page.getByRole('heading', { name: 'All cards' })).toBeVisible();
    const cards = await page.evaluate(() =>
      [...document.querySelectorAll('main li > div')].map((card) => {
        const inFlow = [...card.children].filter(
          (c) => getComputedStyle(c).position !== 'absolute',
        );
        const used = inFlow.reduce((n, c) => n + c.getBoundingClientRect().height, 0);
        return {
          name: card.textContent?.slice(0, 20),
          height: card.getBoundingClientRect().height,
          used,
        };
      }),
    );
    expect(cards).toHaveLength(44);
    const overflowing = cards.filter((c) => c.used > c.height + 0.5);
    expect(overflowing).toEqual([]);
    await context.close();
  });
}
