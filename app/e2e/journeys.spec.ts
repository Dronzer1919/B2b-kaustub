import { Page, expect, test } from '@playwright/test';

async function signIn(page: Page, email = 'supplier@example.com', password = 'password123') {
  const form = page.locator('app-sign-in');
  await form.getByLabel('Email').fill(email);
  await form.getByLabel('Password').fill(password);
  await form.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** Opens the form as a signed-in user. */
async function openForm(page: Page, email?: string) {
  await page.goto('/sign-in?returnUrl=/item/new');
  await signIn(page, email);
  await expect(page.locator('app-item-form').getByText('Step 1 of 3')).toBeVisible();
}

async function fillSteps(page: Page, name: string) {
  const form = page.locator('app-item-form');
  await form.getByLabel('Product name').fill(name);
  await form.getByLabel('Description').fill('A test product.');
  await form.getByRole('button', { name: 'Next' }).click();
  await form.getByLabel('Unit price').fill('5');
  await form.getByLabel('Minimum order quantity').fill('10');
  await form.getByRole('textbox', { name: 'Unit', exact: true }).fill('box');
  await form.getByLabel('Lead time (days)').fill('2');
  await form.getByRole('button', { name: 'Next' }).click();
}

test('wrong sign-in details show an error, then signing in works', async ({ page }) => {
  await page.goto('/sign-in');
  await signIn(page, 'supplier@example.com', 'wrong-password');
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
  await signIn(page);
  await expect(page.locator('app-account ion-list').getByText('Demo Supplier')).toBeVisible();
});

test('a supplier creates a product with a photo and can find it', async ({ page }, info) => {
  const name = `Created ${info.project.name} ${Date.now()}`;
  await openForm(page);
  await fillSteps(page, name);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add photo' }).click();
  await (await chooser).setFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(page.getByAltText('Product photo')).toBeVisible();
  await page.locator('app-item-form').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('app-detail').getByRole('heading', { name })).toBeVisible();

  await page.goto('/catalog');
  await page.getByRole('searchbox').fill(name);
  await expect(page.getByTestId('product-row')).toHaveCount(1);
});

test('a draft survives losing the connection and reopening', async ({ page, context }) => {
  await openForm(page);
  const form = page.locator('app-item-form');
  await form.getByLabel('Product name').fill('My draft product');
  await context.setOffline(true);
  await form.getByLabel('Description').fill('Written while offline.');
  // Wait until the draft is stored before closing the page.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const open = indexedDB.open('app', 1);
            open.onsuccess = () => {
              const get = open.result.transaction('drafts').objectStore('drafts').getAll();
              get.onsuccess = () => resolve(JSON.stringify(get.result));
            };
          }),
      ),
    )
    .toContain('Written while offline.');
  await context.setOffline(false);
  await page.reload();
  await expect(form.getByLabel('Product name')).toHaveValue('My draft product');
  await expect(form.getByLabel('Description')).toHaveValue('Written while offline.');
});

const results = [
  { status: 401, message: '' },
  { status: 403, message: 'Not allowed for this account.' },
  { status: 422, message: 'Check the highlighted fields.' },
  { status: 500, message: 'The server failed.' },
];

for (const { status, message } of results) {
  test(`saving shows the right result for ${status}`, async ({ page }) => {
    await openForm(page);
    await page.route('**/api/products', (route) =>
      route.fulfill({
        status,
        json: {
          code: 'test',
          message,
          ...(status === 422 ? { fields: { name: 'Name rejected.' } } : {}),
        },
      }),
    );
    await fillSteps(page, 'Failing product');
    await page.locator('app-item-form').getByRole('button', { name: 'Save' }).click();
    if (status === 401) {
      await expect(page).toHaveURL(/sign-in/);
      return;
    }
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    if (status === 422) await expect(page.getByText('Name rejected.')).toBeVisible();
  });
}

test('a buyer gets the permission message', async ({ page }) => {
  await openForm(page, 'buyer@example.com');
  await fillSteps(page, 'Buyer product');
  await page.locator('app-item-form').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('Only supplier accounts');
});

test('the theme choice survives a reload', async ({ page }) => {
  await page.goto('/account');
  await page.locator('app-account ion-select').click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/ion-palette-dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/ion-palette-dark/);
});
