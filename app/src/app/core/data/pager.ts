import { signal } from '@angular/core';
import { asAppError } from '../http/app-error';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
  total: number;
}

type Load<T, F> = (query: F & { cursor?: string; limit: number }) => Promise<Page<T>>;

/** The rows of one infinitely scrolled list. */
export class Pager<T extends { id: string }, F extends object = object> {
  private cursor: string | null = null;
  /** Raised by every reload, so an older answer is dropped. */
  private version = 0;
  private busy = false;
  private filters = {} as F;

  /** Null until the first page arrives. */
  readonly items = signal<T[] | null>(null);
  readonly total = signal(0);
  readonly hasMore = signal(false);
  readonly failure = signal('');

  constructor(
    private readonly load: Load<T, F>,
    private readonly pageSize: number,
  ) {}

  /** Fetches again as many rows as are on screen, so the scroll position holds. */
  refresh(): Promise<void> {
    const shown = this.items()?.length ?? 0;
    return this.fetch(null, Math.min(Math.max(this.pageSize, shown), 200));
  }

  setFilters(filters: F): Promise<void> {
    this.filters = filters;
    this.items.set(null);
    return this.fetch(null, this.pageSize);
  }

  async loadMore(): Promise<void> {
    if (this.cursor && !this.busy) await this.fetch(this.cursor, this.pageSize);
  }

  replace(row: T): void {
    this.items.update((all) => all?.map((r) => (r.id === row.id ? row : r)) ?? null);
  }

  private async fetch(cursor: string | null, limit: number): Promise<void> {
    const version = cursor ? this.version : ++this.version;
    this.busy = true;
    this.failure.set('');
    try {
      const page = await this.load({ ...this.filters, cursor: cursor ?? undefined, limit });
      if (version !== this.version) return;
      this.items.update((all) => {
        if (!cursor) return page.items;
        // A row added meanwhile shifts the pages, so one can come twice.
        const seen = new Set(all?.map((r) => r.id));
        return [...(all ?? []), ...page.items.filter((r) => !seen.has(r.id))];
      });
      this.cursor = page.nextCursor;
      this.hasMore.set(!!page.nextCursor);
      this.total.set(page.total);
    } catch (error) {
      if (version === this.version) this.failure.set(asAppError(error).message);
    } finally {
      if (version === this.version) this.busy = false;
    }
  }
}
