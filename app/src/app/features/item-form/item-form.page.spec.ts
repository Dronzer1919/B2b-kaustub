import { TestBed } from '@angular/core/testing';
import { testProviders } from '../../../testing/providers';
import { mockServer } from '../../../testing/mock-server';
import { SessionStore } from '../../core/data/session.store';
import { ItemFormPage } from './item-form.page';

const server = mockServer();
const valid = {
  name: 'Steel bolts',
  category: 'electronics' as const,
  description: 'A box of bolts.',
  price: 4,
  currency: 'USD',
  moq: 10,
  unit: 'box',
  leadTimeDays: 3,
};

describe('ItemFormPage', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterAll(() => server.close());
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: testProviders });
    await TestBed.inject(SessionStore).signIn({
      email: 'supplier@example.com',
      password: 'password123',
    });
  });

  it('stays on a step until its fields are valid', () => {
    const page = TestBed.createComponent(ItemFormPage).componentInstance;
    page.next();
    expect(page.step()).toBe(1);
    expect(page.errors()['name']).toBeTruthy();
    page.form.patchValue(valid);
    page.next();
    expect(page.step()).toBe(2);
  });

  it('puts a server field error on its field and returns to its step', async () => {
    const page = TestBed.createComponent(ItemFormPage).componentInstance;
    page.form.patchValue({ ...valid, name: 'Product 1' });
    page.step.set(3);
    await page.save();
    expect(page.errors()['name']).toBe('A product with this name already exists.');
    expect(page.step()).toBe(1);
  });
});
