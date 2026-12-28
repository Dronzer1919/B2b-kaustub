import { Page, expect, test } from '@playwright/test';

/** The session lives in sessionStorage, so switching accounts means signing in again. */
async function signInAs(
  page: Page,
  role: 'buyer' | 'supplier' | 'manufacturer' | 'admin', returnUrl: string) {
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

test('an admin adds a manufacturer, and the scrolled list shows it', async ({ page }, info) => {
  const name = `Added Maker ${info.project.name}`;
  await page.goto('/home');
  await signInAs(page, 'admin', '/console');
  const console_ = page.locator('app-console');
  await console_.getByRole('button', { name: 'Add manufacturer' }).click();
  const form = console_.locator('app-add-supplier-form');
  await form.getByRole('button', { name: 'Save manufacturer' }).click();
  await expect(form.getByRole('alert')).toContainText('Check the highlighted fields');
  await form.getByLabel('Manufacturer name').fill(name);
  await form.getByLabel('Country').fill('India');
  await form.getByLabel('City').fill('Pune');
  await form.getByLabel('Years trading').fill('3');
  await form.getByLabel('Floor space').fill('900');
  await form.getByLabel('About').fill('Made in a test.');
  await form.getByLabel('India', { exact: true }).check();
  await form.getByRole('button', { name: 'Save manufacturer' }).click();
  await expect(form).toBeHidden();
  await expect(console_.locator('tbody tr').first()).toContainText('Added Maker');

  await page.goto('/suppliers');
  const list = page.locator('app-suppliers');
  const cards = list.locator('article');
  await expect(cards).toHaveCount(10);
  await expect(list.getByRole('link', { name })).toBeVisible();
  await cards.last().scrollIntoViewIfNeeded();
  await expect.poll(() => cards.count()).toBeGreaterThan(10);
});

test('an admin adds a user, suspends them and sees payments', async ({ page }, info) => {
  const email = `added-${info.project.name}@example.com`;
  await page.goto('/home');
  await signInAs(page, 'admin', '/console');
  const console_ = page.locator('app-console');
  await console_.getByRole('button', { name: 'Users', exact: true }).click();
  const users = console_.locator('app-users-tab');
  await users.getByRole('button', { name: 'Add user' }).click();
  await users.getByLabel('Name', { exact: true }).fill('Added Person');
  await users.getByLabel('Company').fill('Acme');
  await users.getByLabel('Email', { exact: true }).fill(email);
  await users.getByLabel('Temporary password').fill('password123');
  await users.getByRole('button', { name: 'Save user' }).click();
  const row = users.locator('tbody tr', { hasText: email });
  await expect(row.locator('.pill')).toHaveText('Active');
  await row.getByRole('button', { name: 'Suspend' }).click();
  await expect(row.locator('.pill')).toHaveText('Suspended');

  await console_.getByRole('button', { name: 'Payments', exact: true }).click();
  await expect(console_.locator('app-payments-tab')).toContainText('Payout due');
});

test('a manufacturer uploads a document and can delete it', async ({ page }, info) => {
  const name = `licence-${info.project.name}.pdf`;
  await page.goto('/home');
  await signInAs(page, 'supplier', '/console');
  const panel = page.locator('app-console app-documents-panel');
  await panel.locator('input[type=file]').setInputFiles({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  const row = panel.locator('li', { hasText: name });
  await expect(row).toBeVisible();
  const download = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toBe(name);
  page.once('dialog', (dialog) => dialog.accept());
  await row.getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
});

test('a manufacturer registers in four steps and an admin approves', async ({ page }, info) => {
  const name = `Stepwise Works ${info.project.name}`;
  await page.goto('/manufacturer/register');
  const form = page.locator('app-manufacturer-register');
  const next = form.getByRole('button', { name: 'Continue' });
  await form.getByLabel('Your name').fill('Asha');
  await form.getByLabel('Business email').fill(`${info.project.name}@maker.example.com`);
  await form.getByLabel('Password').fill('password123');
  await form.getByLabel('Company name').fill(name);
  await form.getByLabel('Country').fill('India');
  await form.getByLabel('City').fill('Pune');
  await form.getByLabel('Years trading').fill('4');
  await form.getByLabel('Floor space').fill('700');
  await form.getByLabel('About your company').fill('Made in a test.');
  await form.getByLabel('India', { exact: true }).check();
  await next.click();
  await expect(form.getByRole('alert')).toContainText('at least one document');
  await form.locator('input[type=file]').setInputFiles({
    name: 'licence.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  await form.getByLabel('Document name').fill('Business licence');
  await next.click();
  await form.getByRole('button', { name: 'Pay (simulated) and continue' }).click();
  await expect(form.locator('dl')).toContainText('Business licence');
  await form.getByRole('button', { name: 'Submit registration' }).click();
  await expect(page.locator('app-console')).toContainText('will review it');

  await signInAs(page, 'admin', '/console');
  const console_ = page.locator('app-console');
  const waiting = console_.locator('[data-application]', { hasText: name });
  await waiting.getByRole('button', { name: 'Verify and onboard' }).click();
  await expect(waiting).toHaveCount(0);
  await expect(console_.locator('tbody tr', { hasText: name })).toBeVisible();
});

// The mock has one demo manufacturer, so only one project can use it.
test('the demo manufacturer sends their company to the admin', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await page.goto('/home');
  await signInAs(page, 'manufacturer', '/manufacturer/register');
  const form = page.locator('app-manufacturer-register');
  await expect(form.getByLabel('Password')).toHaveCount(0);
  await form.getByLabel('Company name').fill('Demo Login Works');
  await form.getByLabel('Country').fill('India');
  await form.getByLabel('City').fill('Pune');
  await form.getByLabel('Years trading').fill('2');
  await form.getByLabel('Floor space').fill('300');
  await form.getByLabel('About your company').fill('Made in a test.');
  await form.getByLabel('India', { exact: true }).check();
  await form.locator('input[type=file]').setInputFiles({
    name: 'licence.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  await form.getByRole('button', { name: 'Continue' }).click();
  await form.getByRole('button', { name: 'Pay (simulated) and continue' }).click();
  await form.getByRole('button', { name: 'Submit registration' }).click();
  await expect(page.locator('app-console')).toContainText('will review it');
  await expect(page.locator('app-console')).toContainText('My documents');
});

test('an admin messages a manufacturer, who replies', async ({ page }, info) => {
  const question = `Please send your licence (${info.project.name})`;
  await page.goto('/home');
  await signInAs(page, 'admin', '/console');
  const row = page.locator('app-console tbody tr', { hasText: 'Example Electronics Co' });
  await row.getByRole('link', { name: 'Message' }).click();
  const messages = page.locator('app-messages');
  await messages.getByLabel('Message').fill(question);
  await messages.getByRole('button', { name: 'Send' }).click();
  await expect(messages.locator('.bubble', { hasText: question })).toBeVisible();

  await signInAs(page, 'supplier', '/messages');
  await messages.getByRole('button', { name: /Platform admin/ }).click();
  await expect(messages.locator('.bubble', { hasText: question })).toBeVisible();
  await messages.getByLabel('Message').fill(`Sent from ${info.project.name}`);
  await messages.getByRole('button', { name: 'Send' }).click();
  await expect(messages.locator('.bubble.own', { hasText: info.project.name })).toBeVisible();
});

test('an admin and a manufacturer edit company details', async ({ page }, info) => {
  const city = `Edited ${info.project.name}`;
  await page.goto('/home');
  await signInAs(page, 'admin', '/console');
  const console_ = page.locator('app-console');
  const row = console_.locator('tbody tr', { hasText: 'Sample Foods Ltd' });
  await row.getByRole('button', { name: 'Edit' }).click();
  const form = console_.locator('app-add-supplier-form');
  await expect(form.getByLabel('Manufacturer name')).toHaveValue('Sample Foods Ltd');
  await form.getByLabel('City').fill(city);
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();
  await row.getByRole('button', { name: 'Edit' }).click();
  await expect(form.getByLabel('City')).toHaveValue(city);

  await signInAs(page, 'supplier', '/console');
  await console_.getByRole('button', { name: 'Edit details' }).click();
  await expect(form.getByLabel('Manufacturer name')).toHaveValue('Example Electronics Co');
  await form.getByLabel('City').fill(city);
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();
});

