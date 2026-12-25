import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, firstValueFrom, map, of, switchMap } from 'rxjs';
import { createProduct } from '../api/fn/products/create-product';
import { getProduct } from '../api/fn/products/get-product';
import { listProducts } from '../api/fn/products/list-products';
import { updateProduct } from '../api/fn/products/update-product';
import { Category, Product, ProductInput, ProductPage, ProductSummary } from '../api/models';
import { AppError, asAppError } from '../http/app-error';

export type { Category, Product, ProductInput, ProductSummary };
export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ProductFilters {
  q: string;
  category: Category | null;
  country: string | null;
  maxMoq: number | null;
  maxPrice: number | null;
  shipsTo: string | null;
  subcategory: string | null;
  verified: boolean;
  sort: Sort;
}

export type Sort = 'relevance' | 'priceAsc' | 'priceDesc' | 'leadTime' | 'rating' | 'popular';

const PAGE_SIZE = 100;
export const NO_FILTERS: ProductFilters = {
  q: '',
  category: null,
  country: null,
  maxMoq: null,
  maxPrice: null,
  shipsTo: null,
  subcategory: null,
  verified: false,
  sort: 'relevance',
};

@Injectable({ providedIn: 'root' })
export class ProductStore {
  private readonly http = inject(HttpClient);
  private readonly requests = new Subject<string | null>();
  private readonly cursor = signal<string | null>(null);
  private readonly loadingMore = signal(false);

  readonly filters = signal<ProductFilters>(NO_FILTERS);
  readonly visible = signal<ProductSummary[]>([]);
  readonly total = signal(0);
  readonly status = signal<LoadStatus>('idle');
  readonly error = signal<AppError | null>(null);

  constructor() {
    this.requests
      .pipe(
        // switchMap cancels the older request, so it can never replace a newer answer.
        switchMap((cursor) =>
          this.fetch(cursor).pipe(
            map((page) => ({ cursor, page, error: null })),
            catchError((error: unknown) => of({ cursor, page: null, error: asAppError(error) })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ cursor, page, error }) => {
        this.loadingMore.set(false);
        this.error.set(error);
        if (!page) {
          this.status.set('error');
          return;
        }
        this.visible.update((items) => (cursor ? [...items, ...page.items] : page.items));
        this.cursor.set(page.nextCursor);
        this.total.set(page.total);
        this.status.set('ready');
      });
  }

  ensureLoaded(): void {
    if (this.status() === 'idle') this.reload();
  }

  /** Cached rows stay on screen while the first page is fetched again. */
  reload(): void {
    this.status.set('loading');
    this.loadingMore.set(false);
    this.requests.next(null);
  }

  loadMore(): void {
    const cursor = this.cursor();
    if (!cursor || this.loadingMore() || this.status() !== 'ready') return;
    this.loadingMore.set(true);
    this.requests.next(cursor);
  }

  setFilters(patch: Partial<ProductFilters>): void {
    const current = this.filters();
    const next = { ...current, ...patch };
    const unchanged = (Object.keys(next) as (keyof ProductFilters)[]).every(
      (key) => next[key] === current[key],
    );
    if (unchanged && this.status() !== 'idle') return;
    this.filters.set(next);
    this.visible.set([]);
    this.cursor.set(null);
    this.reload();
  }

  get(id: string): Promise<Product> {
    return firstValueFrom(getProduct(this.http, '', { id }).pipe(map((r) => r.body)));
  }

  async save(input: ProductInput, id: string | null): Promise<Product> {
    const request = id
      ? updateProduct(this.http, '', { id, body: input })
      : createProduct(this.http, '', { body: input });
    const product = await firstValueFrom(request.pipe(map((r) => r.body)));
    this.reload();
    return product;
  }

  private fetch(cursor: string | null): Observable<ProductPage> {
    const { q, category, country, maxMoq, maxPrice, shipsTo, subcategory, verified, sort } =
      this.filters();
    return listProducts(this.http, '', {
      q: q || undefined,
      category: category ?? undefined,
      country: country ?? undefined,
      maxMoq: maxMoq ?? undefined,
      maxPrice: maxPrice ?? undefined,
      shipsTo: shipsTo ?? undefined,
      subcategory: subcategory ?? undefined,
      verified: verified || undefined,
      sort: sort === 'relevance' ? undefined : sort,
      cursor: cursor ?? undefined,
      limit: PAGE_SIZE,
    }).pipe(map((response) => response.body));
  }
}
