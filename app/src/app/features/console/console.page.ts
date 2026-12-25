import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref, ViewWillEnter } from '@ionic/angular';
import { ProductSummary } from '../../core/data/product.store';
import { SessionStore } from '../../core/data/session.store';
import { Order, Rfq, Supplier, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { imageFor } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';

/** Seller Central for suppliers, operations console for administrators. */
@Component({
  selector: 'app-console',
  imports: [CurrencyPipe, RouterLink, SiteHeader, IonContent, IonHeader, IonRouterLinkWithHref],
  styles: `
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: var(--app-space-3);
      margin-bottom: var(--app-space-3);
    }
    .stats a {
      margin: 0;
      color: inherit;
      text-decoration: none;
    }
    .stats strong {
      display: block;
      font-size: 1.5rem;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
      font-weight: 800;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-wide">
        @if (role() !== 'supplier' && role() !== 'admin') {
          <h1 class="page-title" i18n>Business console</h1>
          <div class="panel">
            <p i18n>Sign in with a supplier or administrator account.</p>
            <a class="btn" routerLink="/sign-in" [queryParams]="{ returnUrl: '/console' }" i18n
              >Sign in</a
            >
          </div>
        } @else {
          <h1 class="page-title">{{ role() === 'admin' ? adminTitle : sellerTitle }}</h1>
          <div class="stats">
            <a class="panel" routerLink="/orders">
              <strong>{{ sales() | currency: 'USD' }}</strong>
              <span i18n>Paid order value</span>
            </a>
            <a class="panel" routerLink="/orders">
              <strong>{{ todo() }}</strong>
              <span>{{ role() === 'admin' ? payoutsLabel : fulfilLabel }}</span>
            </a>
            <a class="panel" routerLink="/requests">
              <strong>{{ openRequests() }}</strong>
              <span i18n>Requests not yet ordered</span>
            </a>
            <a class="panel" routerLink="/orders">
              <strong>{{ orders().length }}</strong>
              <span i18n>Orders</span>
            </a>
          </div>

          @if (role() === 'supplier') {
            <section class="panel">
              <div class="row spread">
                <h2 i18n>My products</h2>
                <a class="btn small" routerLink="/item/new" i18n>Add a product</a>
              </div>
              <div class="table-scroll">
                <table class="data">
                  <thead>
                    <tr>
                      <th i18n>Product</th>
                      <th i18n>Price</th>
                      <th i18n>MOQ</th>
                      <th><span class="sr-only" i18n>Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of products(); track p.id) {
                      <tr>
                        <td>
                          <div class="row">
                            <img class="thumb" [src]="image(p)" alt="" loading="lazy" />
                            <a [routerLink]="['/catalog', p.id]">{{ p.headline ?? p.name }}</a>
                          </div>
                        </td>
                        <td>{{ p.price | currency: p.currency }}</td>
                        <td>{{ p.moq }}</td>
                        <td><a [routerLink]="['/item', p.id, 'edit']" i18n>Edit</a></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          } @else {
            <section class="panel">
              <h2 i18n>Supplier verification</h2>
              <div class="table-scroll">
                <table class="data">
                  <thead>
                    <tr>
                      <th i18n>Supplier</th>
                      <th i18n>Certifications</th>
                      <th i18n>Status</th>
                      <th><span class="sr-only" i18n>Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (s of suppliers(); track s.id) {
                      <tr>
                        <td>
                          <a [routerLink]="['/suppliers', s.id]">{{ s.name }}</a>
                          <div class="muted">{{ s.country }}</div>
                        </td>
                        <td>{{ s.certifications.join(', ') }}</td>
                        <td>
                          <span class="pill" [class.good]="s.verified">{{
                            s.verified ? verifiedLabel : pendingLabel
                          }}</span>
                        </td>
                        <td>
                          <button type="button" class="btn ghost small" (click)="verify(s)">
                            {{ s.verified ? revokeLabel : verifyLabel }}
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          }
        }
      </main>
    </ion-content>
  `,
})
export class ConsolePage implements ViewWillEnter {
  protected readonly session = inject(SessionStore);
  private readonly trade = inject(TradeStore);
  private readonly notifier = inject(Notifier);
  protected readonly image = imageFor;

  protected readonly adminTitle = $localize`Admin console`;
  protected readonly sellerTitle = $localize`Seller Central`;
  protected readonly payoutsLabel = $localize`Payouts to release`;
  protected readonly fulfilLabel = $localize`Orders to fulfil`;
  protected readonly verifiedLabel = $localize`Verified`;
  protected readonly pendingLabel = $localize`Not verified`;
  protected readonly verifyLabel = $localize`Verify`;
  protected readonly revokeLabel = $localize`Revoke`;

  protected readonly role = computed(() => this.session.user()?.role);
  protected readonly orders = signal<Order[]>([]);
  protected readonly rfqs = signal<Rfq[]>([]);
  protected readonly products = signal<ProductSummary[]>([]);
  protected readonly suppliers = signal<Supplier[]>([]);
  protected readonly sales = computed(() =>
    this.orders()
      .filter((o) => o.status !== 'pending_payment' && o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.total, 0),
  );
  protected readonly todo = computed(
    () =>
      this.orders().filter((o) =>
        this.role() === 'admin'
          ? o.status === 'completed' && !o.paidOut
          : o.status === 'paid' || o.status === 'confirmed',
      ).length,
  );
  protected readonly openRequests = computed(
    () => this.rfqs().filter((r) => r.status !== 'accepted').length,
  );

  async ionViewWillEnter(): Promise<void> {
    const user = this.session.user();
    if (!user || user.role === 'buyer') return;
    try {
      const [orders, rfqs] = await Promise.all([this.trade.orders(), this.trade.rfqs()]);
      this.orders.set(orders);
      this.rfqs.set(rfqs);
      if (user.role === 'admin') this.suppliers.set(await this.trade.suppliers());
      else if (user.supplierId) {
        this.products.set((await this.trade.offers(user.supplierId, 30)).items);
      }
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected async verify(supplier: Supplier): Promise<void> {
    try {
      const updated = await this.trade.setVerification(supplier.id, !supplier.verified);
      this.suppliers.update((all) => all.map((s) => (s.id === updated.id ? updated : s)));
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }
}
