import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonRouterLinkWithHref,
  IonSearchbar,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { Category, NO_FILTERS, ProductStore, ProductSummary } from '../../core/data/product.store';
import { RecentStore } from '../../core/data/recent.store';
import { Supplier, TradeStore } from '../../core/data/trade.store';
import { BRAND } from '../../shared/brand';
import { ProductCard } from '../../shared/ui/product-card';

@Component({
  selector: 'app-home',
  imports: [
    CurrencyPipe,
    RouterLink,
    ProductCard,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
    IonSearchbar,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    .hero {
      padding: 36px var(--app-space-5);
      border-radius: 26px;
      background: var(--app-hero);
      color: #fff;
    }
    .hero h1 {
      max-width: 18ch;
      margin: 0 0 8px;
      font-size: clamp(1.8rem, 5vw, 2.8rem);
      font-weight: 800;
      line-height: 1.1;
    }
    .hero p {
      max-width: 52ch;
      margin: 0 0 var(--app-space-4);
    }
    ion-searchbar {
      --background: #fff;
      --color: #16183a;
      --placeholder-color: #555a72;
      --icon-color: #4338ca;
      --border-radius: 14px;
      --box-shadow: none;
      max-width: 560px;
      padding: 0;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: var(--app-space-3);
      padding: 0;
      list-style: none;
    }
    .facts li {
      background: var(--app-surface);
      border: 1px solid var(--app-border);
      border-radius: var(--app-radius);
      padding: var(--app-space-3) var(--app-space-4);
    }
    .facts strong {
      display: block;
      font-size: 1.3rem;
      color: var(--ion-color-primary);
    }
    .cats {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
      gap: var(--app-space-3);
    }
    .cat {
      margin: 0;
      text-align: center;
      font-size: 0.85rem;
      font-weight: 700;
    }
    .cat img {
      display: block;
      width: 100%;
      height: auto;
      border-radius: 10px;
      margin-bottom: 6px;
    }
    .banner {
      margin-top: var(--app-space-4);
      background: var(--app-accent-soft);
    }
    .tile {
      min-height: 130px;
      margin: 0;
      color: #fff;
      border: 0;
    }
    .tile h3 {
      margin: 0 0 6px;
      font-size: 1.3rem;
      font-weight: 800;
    }
    .electronics {
      background: linear-gradient(130deg, #3730a3, #0e7490);
    }
    .grocery {
      background: linear-gradient(130deg, #14532d, #854d0e);
    }
    .sell {
      background: linear-gradient(130deg, #831843, #6d28d9);
    }
  `,
  template: `
    <ion-header>
      <ion-toolbar><ion-title i18n>Home</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-wide">
        <section class="hero rise">
          <h1 i18n>Source electronics and groceries with confidence</h1>
          <p i18n>Compare offers, request quotes and order from suppliers on {{ brand }}.</p>
          <ion-searchbar
            enterkeyhint="search"
            placeholder="Search laptops, rice, scanners…"
            i18n-placeholder
            aria-label="Search the marketplace"
            i18n-aria-label
            (keyup.enter)="search($event)"
          />
        </section>

        <ul class="facts">
          <li><strong>10,000</strong> <span i18n>sample listings</span></li>
          <li><strong>{{ categories.length }}</strong> <span i18n>categories</span></li>
          <li><strong i18n>Quotes</strong> <span i18n>for bulk orders</span></li>
          <li><strong i18n>Tiers</strong> <span i18n>price drops with quantity</span></li>
        </ul>

        <div class="section-head"><h2 i18n>Browse by category</h2></div>
        <div class="cats">
          @for (c of categories; track c.name) {
            <a class="card lift cat" routerLink="/catalog" (click)="browseSub(c.name)">
              <img [src]="'art/' + c.art + '.svg'" alt="" width="96" height="72" />
              <span>{{ c.name }}</span>
            </a>
          }
        </div>

        <div class="section-head"><h2 i18n>Start here</h2></div>
        <div class="grid">
          <a
            class="card lift tile electronics"
            routerLink="/catalog"
            (click)="browse('electronics')"
          >
            <h3 i18n>Electronics</h3>
            <span i18n>Computers, point of sale and accessories</span>
          </a>
          <a class="card lift tile grocery" routerLink="/catalog" (click)="browse('grocery')">
            <h3 i18n>Grocery</h3>
            <span i18n>Rice, spices, oils and pantry staples</span>
          </a>
          <a class="card lift tile sell" routerLink="/item/new">
            <h3 i18n>Sell with us</h3>
            <span i18n>List a product and receive requests</span>
          </a>
        </div>

        @if (bestSellers().length) {
          <div class="section-head"><h2 i18n>Best sellers</h2></div>
          <div class="grid">
            @for (p of bestSellers(); track p.id) {
              <app-product-card [product]="p" />
            }
          </div>
          <section class="card banner">
            <h2 i18n>Need a large or custom order?</h2>
            <p i18n>Open any product and request a quote with your quantity and destination.</p>
            <a class="lift" routerLink="/requests" i18n>View my quote requests</a>
          </section>
        }

        @if (featured().length) {
          <div class="section-head">
            <h2 i18n>From verified suppliers</h2>
            <a routerLink="/catalog" (click)="browse(null)" i18n>See all products</a>
          </div>
          <div class="grid">
            @for (p of featured(); track p.id) {
              <app-product-card [product]="p" />
            }
          </div>
        }

        @if (suppliers().length) {
          <div class="section-head">
            <h2 i18n>Top-rated suppliers</h2>
            <a routerLink="/suppliers" i18n>All suppliers</a>
          </div>
          <div class="grid">
            @for (s of suppliers(); track s.id) {
              <a class="card lift" [routerLink]="['/suppliers', s.id]">
                <strong>{{ s.name }}</strong>
                <div class="muted">{{ s.country }}</div>
                <div>
                  <span class="stars">★ {{ s.rating }}</span> ({{ s.reviews }})
                </div>
              </a>
            }
          </div>
        }

        <div class="section-head"><h2 i18n>Recently viewed</h2></div>
        @if (recent.items().length) {
          <div class="grid">
            @for (item of recent.items(); track item.id) {
              <a class="card lift" [routerLink]="['/catalog', item.id]">
                <strong>{{ item.name }}</strong>
                <div class="price">{{ item.price | currency: item.currency }}</div>
              </a>
            }
          </div>
        } @else {
          <p class="muted" i18n>Products you open appear here.</p>
        }
      </div>
    </ion-content>
  `,
})
export class HomePage implements ViewWillEnter {
  protected readonly brand = BRAND;
  protected readonly recent = inject(RecentStore);
  private readonly products = inject(ProductStore);
  private readonly trade = inject(TradeStore);
  private readonly router = inject(Router);

  protected readonly featured = signal<ProductSummary[]>([]);
  protected readonly suppliers = signal<Supplier[]>([]);
  protected readonly bestSellers = signal<ProductSummary[]>([]);
  protected readonly categories = [
    { name: 'Computers', art: 'laptop' },
    { name: 'Point of sale', art: 'scanner' },
    { name: 'Accessories', art: 'headset' },
    { name: 'Networking & security', art: 'router' },
    { name: 'Power & storage', art: 'ups' },
    { name: 'Rice & grains', art: 'rice' },
    { name: 'Beverages', art: 'coffee' },
    { name: 'Oils & spices', art: 'oil' },
    { name: 'Pantry', art: 'tin' },
    { name: 'Snacks & sweeteners', art: 'nuts' },
  ];

  constructor() {
    void this.recent.load();
  }

  ionViewWillEnter(): void {
    void this.load();
  }

  /** These rails are extras: when they cannot load, the page works without them. */
  private async load(): Promise<void> {
    try {
      const [page, best, suppliers] = await Promise.all([
        this.trade.featured(),
        this.trade.bestSellers(),
        this.trade.suppliers(),
      ]);
      this.featured.set(page.items);
      // One card for each kind of product, its best-selling offer.
      const kinds = new Map([...best.items].reverse().map((p) => [p.headline ?? p.name, p]));
      this.bestSellers.set([...kinds.values()].reverse().slice(0, 8));
      this.suppliers.set([...suppliers].sort((a, b) => b.rating - a.rating).slice(0, 4));
    } catch {
      // Keep whatever is already shown.
    }
  }

  protected browse(category: Category | null): void {
    this.products.setFilters({ ...NO_FILTERS, category });
  }

  protected browseSub(subcategory: string): void {
    this.products.setFilters({ ...NO_FILTERS, subcategory });
  }

  protected search(event: Event): void {
    const q = (event.target as HTMLInputElement).value ?? '';
    this.products.setFilters({ ...NO_FILTERS, q });
    void this.router.navigate(['/catalog']);
  }
}
