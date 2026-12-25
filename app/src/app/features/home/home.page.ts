import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref, ViewWillEnter } from '@ionic/angular';
import { NO_FILTERS, ProductStore, ProductSummary } from '../../core/data/product.store';
import { RecentStore } from '../../core/data/recent.store';
import { Home, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { BRAND, imageFor, photo } from '../../shared/brand';
import { ProductCard } from '../../shared/ui/product-card';
import { SiteFooter } from '../../shared/ui/site-footer';
import { StateView } from '../../shared/ui/state-view';

const PAGE = 24;

@Component({
  selector: 'app-home',
  imports: [
    CurrencyPipe,
    RouterLink,
    ProductCard,
    SiteFooter,
    SiteHeader,
    StateView,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
})
export class HomePage implements ViewWillEnter {
  protected readonly brand = BRAND;
  protected readonly recent = inject(RecentStore);
  private readonly products = inject(ProductStore);
  private readonly trade = inject(TradeStore);

  protected readonly home = signal<Home | null>(null);
  protected readonly failure = signal('');
  protected readonly slide = signal(0);
  protected readonly feed = signal<ProductSummary[]>([]);
  protected readonly cursor = signal<string | null>(null);
  protected readonly loadingMore = signal(false);
  protected readonly banner = computed(() => this.home()?.banners[this.slide()]);
  protected readonly image = imageFor;
  protected readonly photo = photo;

  constructor() {
    void this.recent.load();
  }

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failure.set('');
    try {
      const [home, page] = await Promise.all([
        this.trade.home(),
        this.trade.products(undefined, PAGE),
      ]);
      this.home.set(home);
      this.feed.set(page.items);
      this.cursor.set(page.nextCursor);
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  protected async more(): Promise<void> {
    const cursor = this.cursor();
    if (!cursor || this.loadingMore()) return;
    this.loadingMore.set(true);
    try {
      const page = await this.trade.products(undefined, PAGE, cursor);
      this.feed.update((items) => [...items, ...page.items]);
      this.cursor.set(page.nextCursor);
    } catch (error) {
      this.failure.set(asAppError(error).message);
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected move(step: number): void {
    const count = this.home()?.banners.length ?? 1;
    this.slide.update((index) => (index + step + count) % count);
  }

  protected browse(subcategory: string | null): void {
    this.products.setFilters({ ...NO_FILTERS, subcategory });
  }

  protected find(q: string): void {
    this.products.setFilters({ ...NO_FILTERS, q });
  }
}
