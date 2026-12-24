import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { CurrencyPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonRefresher,
  IonRefresherContent,
  IonRouterLink,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent,
  ViewDidEnter,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular';
import { Category, ProductStore, ProductSummary } from '../../core/data/product.store';
import { HapticsService } from '../../core/platform/haptics.service';
import { NetworkService } from '../../core/platform/network.service';
import { StateView, ViewState } from '../../shared/ui/state-view';

@Component({
  selector: 'app-catalog',
  imports: [
    CurrencyPipe,
    RouterLink,
    ScrollingModule,
    StateView,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonRefresher,
    IonRefresherContent,
    IonRouterLink,
    IonSearchbar,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    cdk-virtual-scroll-viewport {
      height: 100%;
    }
    ion-item {
      height: 72px;
    }
    .filters {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--app-space-2);
      padding: 0 var(--app-space-3);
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
      <ion-toolbar><ion-title i18n>Catalog</ion-title></ion-toolbar>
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
        <div class="filters">
          <ion-select
            label="Category"
            i18n-label
            labelPlacement="stacked"
            interface="popover"
            [value]="store.filters().category"
            (ionChange)="setCategory($event.detail.value)"
          >
            <ion-select-option [value]="null" i18n>All</ion-select-option>
            <ion-select-option value="electronics" i18n>Electronics</ion-select-option>
            <ion-select-option value="grocery" i18n>Grocery</ion-select-option>
          </ion-select>
          <ion-select
            label="Max. MOQ"
            i18n-label
            labelPlacement="stacked"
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
            label="Supplier country"
            i18n-label
            labelPlacement="stacked"
            interface="popover"
            [value]="store.filters().country"
            (ionChange)="store.setFilters({ country: $event.detail.value })"
          >
            <ion-select-option [value]="null" i18n>Any</ion-select-option>
            @for (country of countries; track country) {
              <ion-select-option [value]="country">{{ country }}</ion-select-option>
            }
          </ion-select>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content [scrollY]="false">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      <cdk-virtual-scroll-viewport
        itemSize="72"
        class="ion-content-scroll-host"
        (scrolledIndexChange)="scrolled()"
      >
        <ion-item
          *cdkVirtualFor="let p of store.visible(); trackBy: byId"
          button
          [routerLink]="['/catalog', p.id]"
          (click)="haptics.tap()"
          data-testid="product-row"
        >
          <ion-label>
            <h2>{{ p.name }}</h2>
            <p>
              {{ p.price | currency: p.currency }} · <span i18n>MOQ {{ p.moq }}</span> ·
              {{ p.supplierName }}
            </p>
          </ion-label>
        </ion-item>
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
  protected readonly haptics = inject(HapticsService);
  private readonly network = inject(NetworkService);
  private readonly viewport = viewChild.required(CdkVirtualScrollViewport);
  private readonly destroyRef = inject(DestroyRef);
  private offset = 0;

  protected readonly moqs = [10, 20, 30, 40, 50];
  protected readonly countries = ['India', 'Vietnam', 'Germany'];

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
    // Ionic lays the page out after CDK first measures it. Measure again on resize.
    afterNextRender(() => {
      const viewport = this.viewport();
      const observer = new ResizeObserver(() => viewport.checkViewportSize());
      observer.observe(viewport.elementRef.nativeElement);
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

  protected byId = (_: number, p: ProductSummary) => p.id;

  protected search(event: Event): void {
    const { detail } = event as CustomEvent<{ value?: string | null }>;
    this.store.setFilters({ q: detail.value ?? '' });
  }

  protected setCategory(category: Category | null): void {
    this.store.setFilters({ category });
  }

  protected scrolled(): void {
    const { end } = this.viewport().getRenderedRange();
    if (end >= this.store.visible().length - 20) this.store.loadMore();
  }

  protected refresh(event: RefresherCustomEvent): void {
    this.store.reload();
    void event.target.complete();
  }
}
