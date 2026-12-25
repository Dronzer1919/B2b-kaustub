import { Component, inject, input, signal } from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { ProductSummary } from '../../core/data/product.store';
import { Supplier, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { ProductCard } from '../../shared/ui/product-card';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-supplier',
  imports: [
    ProductCard,
    StateView,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    .cover {
      background: var(--app-hero);
      color: #fff;
      border: 0;
    }
    h1 {
      font-weight: 800;
    }
    .stat strong {
      display: block;
      font-size: 1.6rem;
    }
  `,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/suppliers" /></ion-buttons>
        <ion-title i18n>Supplier</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-wide">
        @if (supplier(); as s) {
          <section class="card cover rise">
            <h1>{{ s.name }}</h1>
            <p>{{ s.about }}</p>
            <p>
              {{ s.country }} ·
              @if (s.verified) {
                <span i18n>Verified by the platform</span>
              } @else {
                <span i18n>Not yet verified</span>
              }
            </p>
          </section>
          <div class="grid">
            <div class="card stat">
              <strong>★ {{ s.rating }}</strong> <span i18n>{{ s.reviews }} reviews</span>
            </div>
            <div class="card stat">
              <strong>{{ s.onTimePercent }}%</strong> <span i18n>On-time delivery</span>
            </div>
            <div class="card stat">
              <strong i18n>{{ s.responseHours }} h</strong> <span i18n>Typical response</span>
            </div>
            <div class="card stat">
              <strong>{{ s.years }}</strong> <span i18n>Years trading</span>
            </div>
          </div>
          <p class="muted" i18n>Performance figures are sample, supplier-provided data.</p>
          <section class="card">
            <h2 i18n>Certifications (supplier-provided)</h2>
            <p class="row">
              @for (c of s.certifications; track c) {
                <span class="pill">{{ c }}</span>
              }
            </p>
            <h2 i18n>Ships to</h2>
            <p>{{ s.shipsTo.join(', ') }}</p>
          </section>
          <div class="section-head"><h2 i18n>Offers</h2></div>
          <div class="grid">
            @for (p of offers(); track p.id) {
              <app-product-card [product]="p" />
            }
          </div>
        } @else if (failure()) {
          <app-state-view state="error" [message]="failure()" (retry)="load()" />
        } @else {
          <app-state-view state="loading" />
        }
      </div>
    </ion-content>
  `,
})
export class SupplierPage implements ViewWillEnter {
  readonly id = input.required<string>();

  private readonly trade = inject(TradeStore);
  protected readonly supplier = signal<Supplier | null>(null);
  protected readonly offers = signal<ProductSummary[]>([]);
  protected readonly failure = signal('');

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
