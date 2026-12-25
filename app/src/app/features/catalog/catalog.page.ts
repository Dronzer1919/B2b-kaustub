import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  IonContent,
  IonHeader,
  IonRefresher,
  IonRefresherContent,
  RefresherCustomEvent,
  ViewDidEnter,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular';
import {
  Category,
  ProductFilters,
  ProductStore,
  ProductSummary,
} from '../../core/data/product.store';
import { CartStore } from '../../core/data/cart.store';
import { asAppError } from '../../core/http/app-error';
import { DESTINATIONS, imageFor } from '../../shared/brand';
import { SiteHeader } from '../../layout/site-header';
import { NetworkService } from '../../core/platform/network.service';
import { ProductCard, type CardProduct } from '../../shared/ui/product-card';
import { Notifier } from '../../shared/ui/notifier.service';
import { StateView, ViewState } from '../../shared/ui/state-view';

@Component({
  selector: 'app-catalog',
  imports: [
    ScrollingModule,
    ProductCard,
    StateView,
    IonContent,
    IonHeader,
    IonRefresher,
    IonRefresherContent,
    SiteHeader,
  ],
  styleUrl: './catalog.page.css',
  templateUrl: './catalog.page.html',
})
export class CatalogPage implements ViewWillEnter, ViewDidEnter, ViewWillLeave {
  protected readonly store = inject(ProductStore);
  protected readonly cart = inject(CartStore);
  private readonly network = inject(NetworkService);
  private readonly notifier = inject(Notifier);
  private readonly viewport = viewChild.required(CdkVirtualScrollViewport);
  private readonly destroyRef = inject(DestroyRef);
  private offset = 0;

  protected readonly open = signal(false);
  protected readonly addingId = signal<string | null>(null);
  protected readonly columns = signal(1);
  protected readonly destinations = DESTINATIONS;
  protected readonly prices = [50, 250, 1000, 5000];
  protected readonly subcategories = [
    'Computers',
    'Point of sale',
    'Accessories',
    'Networking & security',
    'Power & storage',
    'Rice & grains',
    'Beverages',
    'Oils & spices',
    'Pantry',
    'Snacks & sweeteners',
  ];
  protected readonly categories: { value: Category | null; label: string }[] = [
    { value: null, label: $localize`All` },
    { value: 'electronics', label: $localize`Electronics` },
    { value: 'grocery', label: $localize`Grocery` },
  ];

  /** Every filter in use, with the patch that removes it. */
  protected readonly active = computed(() => {
    const f = this.store.filters();
    const list: { label: string; clear: Partial<ProductFilters> }[] = [];
    if (f.subcategory) list.push({ label: f.subcategory, clear: { subcategory: null } });
    if (f.maxMoq) list.push({ label: $localize`MOQ ≤ ${f.maxMoq}`, clear: { maxMoq: null } });
    if (f.maxPrice)
      list.push({ label: $localize`Price ≤ ${f.maxPrice}`, clear: { maxPrice: null } });
    if (f.country) list.push({ label: $localize`From ${f.country}`, clear: { country: null } });
    if (f.shipsTo) list.push({ label: $localize`To ${f.shipsTo}`, clear: { shipsTo: null } });
    if (f.verified) list.push({ label: $localize`Verified`, clear: { verified: false } });
    return list;
  });

  protected readonly moqs = [10, 20, 30, 40, 50];
  protected readonly countries = ['India', 'Vietnam', 'Germany'];
  protected readonly rows = computed(() => {
    const products = this.store.visible();
    const columns = this.columns();
    const result: ProductSummary[][] = [];
    for (let index = 0; index < products.length; index += columns) {
      result.push(products.slice(index, index + columns));
    }
    return result;
  });

  /** Null when there are rows to show. Cached rows stay visible during a refresh or a failure. */
  protected readonly state = computed<ViewState | null>(() => {
    if (this.store.visible().length) return null;
    if (!this.network.online()) return 'offline';
    const status = this.store.status();
    if (status === 'error') return 'error';
    return status === 'ready' ? 'empty' : 'loading';
  });

  protected readonly message = computed(() => {
    switch (this.state()) {
      case 'offline':
        return $localize`You are offline.`;
      case 'error':
        return this.store.error()?.message ?? '';
      default:
        return $localize`No products match. Try a shorter search or fewer filters.`;
    }
  });

  constructor() {
    // Re-measure after Ionic layout and adapt virtual rows to the available viewport width.
    afterNextRender(() => {
      const viewport = this.viewport();
      const element = viewport.elementRef.nativeElement;
      const observer = new ResizeObserver(() => {
        const width = element.clientWidth;
        const columns = width >= 980 ? 4 : width >= 740 ? 3 : 2;
        if (columns !== this.columns()) this.columns.set(columns);
        viewport.checkViewportSize();
      });
      observer.observe(element);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  ionViewWillEnter(): void {
    this.store.ensureLoaded();
  }

  ionViewDidEnter(): void {
    if (this.offset) this.viewport().scrollToOffset(this.offset);
  }

  ionViewWillLeave(): void {
    this.offset = this.viewport().measureScrollOffset();
  }

  protected byRow = (index: number, row: ProductSummary[]) => row[0]?.id ?? String(index);

  protected async addToCart(summary: CardProduct): Promise<void> {
    if (this.addingId()) return;
    this.addingId.set(summary.id);
    try {
      const product = await this.store.get(summary.id);
      await this.cart.add(product, imageFor(product), product.moq);
      await this.notifier.show($localize`Added to cart.`);
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    } finally {
      this.addingId.set(null);
    }
  }

  protected setCategory(category: Category | null): void {
    this.store.setFilters({ category, subcategory: null });
  }

  protected scrolled(): void {
    const { end } = this.viewport().getRenderedRange();
    if (end >= this.rows().length - 4) this.store.loadMore();
  }

  protected refresh(event: RefresherCustomEvent): void {
    this.store.reload();
    void event.target.complete();
  }
}
