import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/catalog');
  await expect(page.getByTestId('product-row').first()).toBeVisible();
});

test('search, open a product and go back', async ({ page }) => {
  await page.getByRole('searchbox').fill('Product 4999');
  await expect(page.getByTestId('product-row')).toHaveCount(1);
  await page.getByTestId('product-row').getByRole('link').first().click();
  await expect(page).toHaveURL(/catalog\/p-4999$/);
  // Scope to the page: Ionic keeps the previous page in the DOM.
  await expect(page.locator('app-detail').getByText('5,009').first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/catalog$/);
});

test('going back keeps the list position', async ({ page }) => {
  const list = page.locator('cdk-virtual-scroll-viewport');
  const width = await list.evaluate((el) => el.clientWidth);
  const columns = width >= 980 ? 4 : width >= 740 ? 3 : 2;
  const targetRow = Math.floor(44 / columns);
  await list.evaluate((el, row) => el.scrollTo(0, row * 420), targetRow);
  const row = page.locator('[data-testid="product-row"][data-product-id="p-45"]');
  await expect(row).toBeInViewport();
  await row.getByRole('link').first().click();
  await expect(page).toHaveURL(/catalog\/p-45$/);
  await page.goBack();
  await expect(row).toBeInViewport();
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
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
  const reachesViewportBottom = await rows.evaluateAll((elements) => {
    const viewport = document.querySelector('cdk-virtual-scroll-viewport')?.getBoundingClientRect();
    if (!viewport) return false;
    return elements.some((element) => {
      const card = element.getBoundingClientRect();
      return card.top < viewport.bottom && card.bottom >= viewport.bottom - 40;
    });
  });
  expect(reachesViewportBottom).toBe(true);
});

test('adds the minimum-order quantity from a product card', async ({ page }) => {
  const firstProduct = page.getByTestId('product-row').first();
  const name = await firstProduct.locator('h3').innerText();
  await firstProduct.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByText('Added to cart.')).toBeVisible();

  await page.goto('/cart');
  await expect(page.locator('app-cart').getByText(name)).toBeVisible();
});

test('scrolling loads the next page', async ({ page }) => {
  const list = page.locator('cdk-virtual-scroll-viewport');
  const next = page.waitForResponse((r) => r.url().includes('cursor=100'));
  await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  expect((await next).ok()).toBe(true);
});
