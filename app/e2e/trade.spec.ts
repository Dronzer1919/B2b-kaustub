import { Page, expect, test } from '@playwright/test';

/** The session lives in sessionStorage, so switching accounts means signing in again. */
async function signInAs(page: Page, role: 'buyer' | 'supplier' | 'admin', returnUrl: string) {
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`/sign-in?returnUrl=${returnUrl}`);
  const form = page.locator('app-sign-in');
  await form.getByRole('button', { name: `Fill demo ${role}` }).click();
  await form.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${returnUrl}$`));
}

async function checkout(page: Page) {
  const form = page.locator('app-checkout');
  await form.getByLabel('Street address').fill('1 Market Road');
  await form.getByLabel('City').fill('Pune');
  await form.getByLabel('Postal code').fill('411001');
  await form.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/orders$/);
}

// One mock server keeps state, so each project works on the order it creates.
test('order from checkout to payout across buyer, supplier and admin', async ({ page }) => {
  await page.goto('/home');
  await signInAs(page, 'buyer', '/home');
  await page.goto('/catalog/p-1');
  await page.locator('app-detail').getByRole('button', { name: 'Start order' }).click();
  await checkout(page);

  const orders = page.locator('app-orders');
  const newest = orders.locator('article').first();
  const id = await newest.getAttribute('data-order');
  const order = orders.locator(`article[data-order="${id}"]`);
  await newest.getByRole('button', { name: 'Pay now (simulated)' }).click();
  await expect(order.locator('.pill')).toHaveText('Paid');

  await signInAs(page, 'supplier', '/orders');
  await order.getByRole('button', { name: 'Confirm order' }).click();
  await order.getByLabel('Tracking number').fill('TRK-123');
  await order.getByRole('button', { name: 'Mark as shipped' }).click();
  await expect(order.locator('.pill')).toHaveText('Shipped');

  await signInAs(page, 'buyer', '/orders');
  await order.getByRole('button', { name: 'Confirm receipt' }).click();
  await order.getByLabel('Review', { exact: true }).fill('Arrived as described.');
  await order.getByRole('button', { name: 'Submit review' }).click();
  await expect(order.getByRole('button', { name: 'Submit review' })).toHaveCount(0);

  await signInAs(page, 'admin', '/orders');
  await order.getByRole('button', { name: 'Release payout' }).click();
  await expect(order.getByText('Supplier paid out')).toBeVisible();
});

test('a sourcing request gets several quotes and one becomes an order', async ({ page }) => {
  await page.goto('/home');
  await signInAs(page, 'buyer', '/rfq/new');
  const form = page.locator('app-rfq-new');
  const title = `Label printers ${Date.now()}`;
  await form.getByLabel('Product you are looking for').fill(title);
  await form.getByLabel('Quantity').fill('50');
  await form.getByRole('button', { name: 'Post request' }).click();

  const request = page.locator('app-requests article').filter({ hasText: title });
  const accept = request.getByRole('button', { name: 'Accept and order' });
  await expect(accept.nth(1)).toBeVisible();
  await accept.first().click();
  await expect(page).toHaveURL(/orders$/);
  await expect(page.locator('app-orders article').filter({ hasText: title })).toHaveCount(1);
});

test('a new buyer registers, chats with a supplier and orders a sample', async ({ page }) => {
  await page.goto('/register');
  const form = page.locator('app-register');
  await form.getByLabel('Your name').fill('New Buyer');
  await form.getByLabel('Company').fill('New Stores');
  await form.getByLabel('Business email').fill(`new${Date.now()}${Math.random()}@example.com`);
  await form.getByLabel('Password').fill('password123');
  await form.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/home$/);

  await page.goto('/catalog/p-2');
  await page.locator('app-detail').getByRole('button', { name: 'Chat now' }).click();
  const chat = page.locator('app-messages');
  await chat.getByLabel('Message').fill('Is this available?');
  await chat.getByRole('button', { name: 'Send' }).click();
  await expect(chat.getByText('Is this available?')).toBeVisible();

  await page.goto('/catalog/p-2');
  await page.locator('app-detail').getByRole('button', { name: 'Order sample' }).click();
  await expect(page.locator('app-checkout').getByText('(sample)')).toBeVisible();
  await checkout(page);
  await expect(page.locator('app-orders article')).toHaveCount(1);
});
