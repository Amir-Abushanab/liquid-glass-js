import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

// The Astro adapter's markup is on screen before mountGlass runs. These pin what the
// stylesheet alone has to guarantee for that window, in the layout that showed it up:
// a glass bar inside a fixed, full-width header.
const css = readFileSync(
  fileURLToPath(new URL('../packages/core/src/css/glass.css', import.meta.url)),
  'utf8',
);

const shell = (attrs: string, extra = '') => `
  <div class="ps-glass ${attrs}" style="--g-radius:20px; --g-tint:14; --g-margin:28px;" data-glass>
    <div class="ps-glass__surface"></div>
    <div class="ps-glass__tint"></div>
    <div class="ps-glass__rim"></div>
    <div class="ps-glass__content"><div style="height:60px"></div>${extra}</div>
  </div>`;

async function render(page: Page, glass: string, sheet = ''): Promise<void> {
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.setContent(`<!doctype html>
    <style>
      body { margin: 0; }
      header { position: fixed; inset: 0 0 auto 0; padding-top: 10px; }
      .wrap { position: static; width: 800px; height: 60px; margin-inline: auto; }
      ${sheet}
    </style>
    <style>${css}</style>
    <header><div class="wrap">${glass}</div></header>`);
}

const box = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });

test('a pending root holds its layers before the mount', async ({ page }) => {
  await render(page, shell('" data-glass-pending="'));
  const root = await box(page, '.ps-glass');
  expect(root).toEqual({ x: 200, y: 10, width: 800, height: 60 });
  for (const layer of ['surface', 'tint', 'rim']) {
    expect(await box(page, `.ps-glass__${layer}`), layer).toEqual(root);
  }
});

test('without the marker the layers size against the positioned ancestor', async ({ page }) => {
  // The failure the marker exists for. If this ever stops holding, the rule above has
  // nothing left to do and can go.
  await render(page, shell(''));
  expect(await box(page, '.ps-glass__rim')).toEqual({ x: 0, y: 0, width: 1200, height: 70 });
});

test("a consumer's layered position survives the pending state", async ({ page }) => {
  // Tailwind v4's shape: the utility sits in a cascade layer, which any unlayered
  // declaration beats. Paint containment leaves `position` alone, so it still wins.
  await render(
    page,
    shell('absolute inset-0" data-glass-pending="'),
    `@layer utilities { .absolute { position: absolute; } .inset-0 { inset: 0; } }
     .wrap { position: relative; }`,
  );
  expect(await page.locator('.ps-glass').evaluate((el) => getComputedStyle(el).position)).toBe(
    'absolute',
  );
  const root = await box(page, '.ps-glass');
  expect(root).toEqual({ x: 200, y: 10, width: 800, height: 60 });
  expect(await box(page, '.ps-glass__rim')).toEqual(root);
});

test('the containment ends with the pending state', async ({ page }) => {
  const fixed = '<div class="overlay" style="position:fixed; inset:0"></div>';
  await render(page, shell('" data-glass-pending="', fixed));
  const viewport = { x: 0, y: 0, width: 1200, height: 600 };
  // Held while pending: the cost of the containment, and why it is not permanent.
  expect(await box(page, '.overlay')).toEqual({ x: 200, y: 10, width: 800, height: 60 });
  // What mountGlass does to a static root.
  await page.locator('.ps-glass').evaluate((el: HTMLElement) => {
    el.style.position = 'relative';
    el.removeAttribute('data-glass-pending');
  });
  expect(await box(page, '.overlay')).toEqual(viewport);
  const root = await box(page, '.ps-glass');
  expect(await box(page, '.ps-glass__rim')).toEqual(root);
});
