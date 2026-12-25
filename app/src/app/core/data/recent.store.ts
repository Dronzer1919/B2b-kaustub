import { Injectable, inject, signal } from '@angular/core';
import { SettingsStorage } from '../platform/settings-storage.service';
import { ProductSummary } from './product.store';

export type RecentProduct = Pick<
  ProductSummary,
  'id' | 'name' | 'headline' | 'art' | 'price' | 'currency'
>;

@Injectable({ providedIn: 'root' })
export class RecentStore {
  private readonly storage = inject(SettingsStorage);
  readonly items = signal<RecentProduct[]>([]);
  private loaded?: Promise<void>;

  load(): Promise<void> {
    this.loaded ??= this.storage.get<RecentProduct[]>('recent').then((items) => {
      this.items.set(items ?? []);
    });
    return this.loaded;
  }

  async add({ id, name, headline, art, price, currency }: ProductSummary): Promise<void> {
    await this.load();
    const rest = this.items().filter((item) => item.id !== id);
    this.items.set([{ id, name, headline, art, price, currency }, ...rest].slice(0, 6));
    await this.storage.set('recent', this.items());
  }
}
