import { TestBed } from '@angular/core/testing';
import { testProviders } from '../../../testing/providers';
import { mockServer } from '../../../testing/mock-server';
import { ProductStore } from './product.store';

const server = mockServer();

describe('ProductStore', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterAll(() => server.close());
  beforeEach(() => TestBed.configureTestingModule({ providers: testProviders }));

  const ready = (store: ProductStore) =>
    vi.waitFor(() => expect(store.status()).toBe('ready'));

  it('loads a first page and then the next one', async () => {
    const store = TestBed.inject(ProductStore);
    store.ensureLoaded();
    await ready(store);
    expect(store.total()).toBe(10000);
    expect(store.visible().length).toBe(100);
    store.loadMore();
    await vi.waitFor(() => expect(store.visible().length).toBe(200));
  });

  it('shows only the answer to the newest search', async () => {
    const store = TestBed.inject(ProductStore);
    store.setFilters({ q: 'Product 1' });
    store.setFilters({ q: 'Product 4999' });
    await ready(store);
    expect(store.visible().map((p) => p.id)).toEqual(['p-4999']);
  });

  it('filters by category and reports an empty result', async () => {
    const store = TestBed.inject(ProductStore);
    store.setFilters({ category: 'grocery' });
    await ready(store);
    expect(store.visible().every((p) => p.category === 'grocery')).toBe(true);
    store.setFilters({ q: 'nothing matches this' });
    await ready(store);
    expect(store.visible()).toEqual([]);
  });
});
