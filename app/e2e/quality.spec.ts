import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const screens = [
  '/home',
  '/about',
  '/catalog',
  '/catalog/p-1',
  '/suppliers',
  '/suppliers/s-1',
  '/cart',
  '/rfq/new',
  '/account',
  '/sign-in',
  '/register',
  '/item/new',
];

for (const scheme of ['light', 'dark'] as const) {
  for (const path of screens) {
    test(`${path} has no serious accessibility violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(path);
      await expect(page.locator('ion-router-outlet :is(h1, ion-title)').first()).toBeVisible();
      await expect(page.locator('ion-skeleton-text')).toHaveCount(0);
      const { violations } = await new AxeBuilder({ page }).analyze();
      const serious = violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''));
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    });
  }
}

for (const width of [320, 768, 1280]) {
  test(`no horizontal scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const path of screens) {
      await page.goto(path);
      await expect(page.locator('ion-router-outlet :is(h1, ion-title)').first()).toBeVisible();
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      expect(fits, path).toBe(true);
    }
  });
}
