import { Component, inject, input, signal } from '@angular/core';
import { IonContent, IonHeader, IonRouterLinkWithHref, ViewWillEnter } from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { ProductSummary } from '../../core/data/product.store';
import { Supplier, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { photo } from '../../shared/brand';
import { SiteFooter } from '../../shared/ui/site-footer';
import { ProductCard } from '../../shared/ui/product-card';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-supplier',
  imports: [
    ProductCard,
    StateView,
    RouterLink,
    SiteHeader,
    SiteFooter,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
  ],
  styles: `
    .cover {
      position: relative;
      overflow: hidden;
      min-height: 200px;
      padding: var(--app-space-5);
      border-radius: var(--app-radius);
      background: #2b1608;
      color: #fff;
    }
    .cover img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.3;
    }
    .cover > div {
      position: relative;
    }
    h1 {
      font-weight: 800;
    }
    h2 {
      font-size: 1.05rem;
      font-weight: 800;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: var(--app-space-3);
      margin: var(--app-space-3) 0;
    }
    .stats .panel {
      margin: 0;
    }
    .stats strong {
      display: block;
      font-size: 1.4rem;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-wide">
        @if (supplier(); as s) {
          <section class="cover">
            <img [src]="photo(s.cover)" alt="" />
            <div>
              <h1>{{ s.name }}</h1>
              <p>{{ s.about }}</p>
              <p i18n>{{ s.businessType }} · {{ s.city }}, {{ s.country }}</p>
              <p>
                @if (s.verified) {
                  <span i18n>Verified by the platform</span>
                } @else {
                  <span i18n>Not yet verified</span>
                }
              </p>
              <a class="btn" routerLink="/messages" [queryParams]="{ supplier: s.id }" i18n
                >Contact supplier</a
              >
            </div>
          </section>
          <div class="stats">
            <div class="panel">
              <strong>{{ s.reviews ? '★ ' + s.rating : '—' }}</strong>
              <span i18n>{{ s.reviews }} reviews</span>
            </div>
            <div class="panel">
              <strong>{{ s.onTimePercent ? s.onTimePercent + '%' : '—' }}</strong> <span i18n>On-time delivery</span>
            </div>
            <div class="panel">
              <strong i18n>≤ {{ s.responseHours }} h</strong> <span i18n>Response time</span>
            </div>
            <div class="panel">
              <strong>{{ s.years }}</strong> <span i18n>Years trading</span>
            </div>
            <div class="panel">
              <strong>{{ s.employees }}</strong> <span i18n>Employees</span>
            </div>
            <div class="panel">
              <strong i18n>{{ s.factorySize }} m²</strong> <span i18n>Floor space</span>
            </div>
          </div>
          <section class="panel">
            <h2 i18n>Certifications (supplier-provided)</h2>
            <p class="row">
              @for (c of s.certifications; track c) {
                <span class="pill">{{ c }}</span>
              }
            </p>
            <h2 i18n>Capabilities</h2>
            <p class="row">
              @for (c of s.capabilities; track c) {
                <span class="pill">{{ c }}</span>
              }
            </p>
            <h2 i18n>Ships to</h2>
            <p>{{ s.shipsTo.join(', ') }}</p>
            <p class="muted" i18n>Company figures are sample data.</p>
          </section>
          <div class="section-head"><h2 i18n>Products</h2></div>
          <div class="cards">
            @for (p of offers(); track p.id) {
              <app-product-card [product]="p" />
            }
          </div>
        } @else if (failure()) {
          <app-state-view state="error" [message]="failure()" (retry)="load()" />
        } @else {
          <app-state-view state="loading" />
        }
      </main>
      <app-site-footer />
    </ion-content>
  `,
})
export class SupplierPage implements ViewWillEnter {
  readonly id = input.required<string>();

  private readonly trade = inject(TradeStore);
  protected readonly supplier = signal<Supplier | null>(null);
  protected readonly offers = signal<ProductSummary[]>([]);
  protected readonly failure = signal('');
  protected readonly photo = photo;

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    const id = this.id();
    this.failure.set('');
    try {
      const [supplier, page] = await Promise.all([this.trade.supplier(id), this.trade.offers(id)]);
      if (id !== this.id()) return;
      this.supplier.set(supplier);
      this.offers.set(page.items);
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }
}
