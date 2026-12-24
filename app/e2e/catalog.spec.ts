import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/catalog');
  await expect(page.getByTestId('product-row').first()).toBeVisible();
});

test('search, open a product and go back', async ({ page }) => {
  await page.getByRole('searchbox').fill('Product 4999');
  await expect(page.getByTestId('product-row')).toHaveCount(1);
  await page.getByTestId('product-row').click();
  await expect(page).toHaveURL(/catalog\/p-4999$/);
  // Scope to the page: Ionic keeps the previous page in the DOM.
  await expect(page.locator('app-detail').getByText('5,009')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/catalog$/);
});

test('going back keeps the list position', async ({ page }) => {
  const list = page.locator('cdk-virtual-scroll-viewport');
  await list.evaluate((el) => el.scrollTo(0, 3000));
  const row = page.getByTestId('product-row').filter({ hasText: /Product 45\b/ });
  await row.click();
  await expect(page).toHaveURL(/catalog\/p-45$/);
  await page.goBack();
  await expect(row).toBeInViewport();
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(2000);
});

test('shows the empty state when nothing matches', async ({ page }) => {
  await page.getByRole('searchbox').fill('no such thing');
  await expect(page.getByText('No products match.')).toBeVisible();
});

test('rows fill the screen but stay bounded', async ({ page }) => {
  const list = page.locator('cdk-virtual-scroll-viewport');
  const rows = page.getByTestId('product-row');
  await expect
    .poll(async () => {
      const box = await list.boundingBox();
      const last = await rows.last().boundingBox();
      return !!box && !!last && last.y + last.height >= box.y + box.height;
    })
    .toBe(true);
  expect(await rows.count()).toBeLessThan(60);
});

test('scrolling loads the next page', async ({ page }) => {
  const list = page.locator('cdk-virtual-scroll-viewport');
  const next = page.waitForResponse((r) => r.url().includes('cursor=100'));
  await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  expect((await next).ok()).toBe(true);
});
