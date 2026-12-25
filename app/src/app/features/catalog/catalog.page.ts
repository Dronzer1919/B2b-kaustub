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
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToggle,
  IonToolbar,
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
    IonSearchbar,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToggle,
    IonToolbar,
  ],
  styles: `
    cdk-virtual-scroll-viewport {
      height: 100%;
    }
    .product-row {
      display: grid;
      grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
      gap: var(--app-space-4);
      height: 420px;
      padding: var(--app-space-2) var(--app-space-4);
    }
    .bar {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding: 6px var(--app-space-3);
    }
    .filters {
      max-height: 45vh;
      overflow: auto;
      padding: var(--app-space-2) var(--app-space-3);
    }
    ion-toggle {
      grid-column: 1 / -1;
    }
    .overlay {
      position: absolute;
      inset: 0;
      overflow: auto;
      background: var(--ion-background-color);
    }
  `,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title i18n>Catalog</ion-title>
        <span slot="end" class="muted ion-padding-end" role="status" i18n>
          {{ store.total() }} offers
        </span>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          debounce="200"
          [value]="store.filters().q"
          (ionInput)="search($event)"
          aria-label="Search products"
          i18n-aria-label
        />
      </ion-toolbar>
      <ion-toolbar>
        <div class="row bar">
          @for (c of categories; track c.value) {
            <button
              type="button"
              class="chip"
              [attr.aria-pressed]="store.filters().category === c.value"
              (click)="setCategory(c.value)"
            >
              {{ c.label }}
            </button>
          }
          <button
            type="button"
            class="chip"
            aria-controls="filters"
            [attr.aria-expanded]="open()"
            (click)="open.set(!open())"
          >
            <span i18n>Filters</span>
            @if (active().length) {
              ({{ active().length }})
            }
          </button>
          @for (filter of active(); track filter.label) {
            <button type="button" class="chip" (click)="store.setFilters(filter.clear)">
              {{ filter.label }} <span aria-hidden="true">✕</span>
              <span class="ion-hide" i18n>Remove</span>
            </button>
          }
        </div>
        @if (open()) {
          <div class="filters fields" id="filters">
            <ion-select
              label="Sort by"
              i18n-label
              labelPlacement="stacked"
              fill="outline"
              interface="popover"
              [value]="store.filters().sort"
              (ionChange)="store.setFilters({ sort: $event.detail.value })"
            >
              <ion-select-option value="relevance" i18n>Relevance</ion-select-option>
              <ion-select-option value="popular" i18n>Best selling</ion-select-option>
              <ion-select-option value="priceAsc" i18n>Price: low to high</ion-select-option>
              <ion-select-option value="priceDesc" i18n>Price: high to low</ion-select-option>
              <ion-select-option value="leadTime" i18n>Fastest lead time</ion-select-option>
              <ion-select-option value="rating" i18n>Supplier rating</ion-select-option>
            </ion-select>
            <ion-select
              label="Max. MOQ"
              i18n-label
              labelPlacement="stacked"
              fill="outline"
              interface="popover"
              [value]="store.filters().maxMoq"
              (ionChange)="store.setFilters({ maxMoq: $event.detail.value })"
            >
              <ion-select-option [value]="null" i18n>Any</ion-select-option>
              @for (moq of moqs; track moq) {
                <ion-select-option [value]="moq">{{ moq }}</ion-select-option>
              }
            </ion-select>
            <ion-select
              label="Max. unit price (USD)"
              i18n-label
              labelPlacement="stacked"
              fill="outline"
              interface="popover"
              [value]="store.filters().maxPrice"
              (ionChange)="store.setFilters({ maxPrice: $event.detail.value })"
            >
              <ion-select-option [value]="null" i18n>Any</ion-select-option>
              @for (price of prices; track price) {
                <ion-select-option [value]="price">{{ price }}</ion-select-option>
              }
            </ion-select>
            <ion-select
              label="Supplier country"
              i18n-label
              labelPlacement="stacked"
              fill="outline"
              interface="popover"
              [value]="store.filters().country"
              (ionChange)="store.setFilters({ country: $event.detail.value })"
            >
              <ion-select-option [value]="null" i18n>Any</ion-select-option>
              @for (country of countries; track country) {
                <ion-select-option [value]="country">{{ country }}</ion-select-option>
              }
            </ion-select>
            <ion-select
              label="Ships to"
              i18n-label
              labelPlacement="stacked"
              fill="outline"
              interface="popover"
              [value]="store.filters().shipsTo"
              (ionChange)="store.setFilters({ shipsTo: $event.detail.value })"
            >
              <ion-select-option [value]="null" i18n>Any destination</ion-select-option>
              @for (country of destinations; track country) {
                <ion-select-option [value]="country">{{ country }}</ion-select-option>
              }
            </ion-select>
            <ion-toggle
              [checked]="store.filters().verified"
              (ionChange)="store.setFilters({ verified: $event.detail.checked })"
              i18n
            >
              Verified suppliers only
            </ion-toggle>
          </div>
        }
      </ion-toolbar>
    </ion-header>

    <ion-content [scrollY]="false">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      <cdk-virtual-scroll-viewport
        itemSize="420"
        class="ion-content-scroll-host"
        (scrolledIndexChange)="scrolled()"
      >
        <div
          class="product-row"
          *cdkVirtualFor="let row of rows(); trackBy: byRow"
          [style.--columns]="columns()"
        >
          @for (p of row; track p.id) {
            <app-product-card
              [product]="p"
              [showCart]="true"
              [adding]="addingId() === p.id"
              (addToCart)="addToCart($event)"
              data-testid="product-row"
              [attr.data-product-id]="p.id"
            />
          }
        </div>
      </cdk-virtual-scroll-viewport>
      @if (state(); as current) {
        <app-state-view
          class="overlay"
          [state]="current"
          [message]="message()"
          (retry)="store.reload()"
        />
      }
    </ion-content>
  `,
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
        const columns = width >= 980 ? 3 : width >= 620 ? 2 : 1;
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

  protected search(event: Event): void {
    const { detail } = event as CustomEvent<{ value?: string | null }>;
    this.store.setFilters({ q: detail.value ?? '' });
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
