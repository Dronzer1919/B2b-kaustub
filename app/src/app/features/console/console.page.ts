import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  InfiniteScrollCustomEvent,
  IonContent,
  IonHeader,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRouterLinkWithHref,
  ViewWillEnter,
} from '@ionic/angular';
import { ProductSummary } from '../../core/data/product.store';
import { Application, ApplicationStore } from '../../core/data/application.store';
import { SessionStore } from '../../core/data/session.store';
import { Pager } from '../../core/data/pager';
import { Order, Rfq, Supplier, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { imageFor } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';
import { ItemFormPage } from '../../shared/product-form/item-form.page';
import { AddSupplierForm } from './add-supplier.form';
import { DocumentsPanel } from './documents.panel';
import { PaymentsTab } from './payments.tab';
import { UsersTab } from './users.tab';

/** Seller Central for suppliers, operations console for administrators. */
@Component({
  selector: 'app-console',
  imports: [
    AddSupplierForm,
    ItemFormPage,
    DocumentsPanel,
    PaymentsTab,
    UsersTab,
    CurrencyPipe,
    RouterLink,
    SiteHeader,
    IonContent,
    IonHeader,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonRouterLinkWithHref,
  ],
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
            @if (!session.user()?.supplierId) {
              <div class="panel">
                <p i18n>Add your company details to send a request to the administrator.</p>
                <a class="btn" routerLink="/manufacturer/register" i18n>Register your company</a>
              </div>
            }
            @if (session.user()?.supplierId; as ownId) {
              <section class="panel row spread">
                <div>
                  <h2 i18n>Company details</h2>
                  <p class="muted" i18n>
                    Changing the company name or country removes the Verified badge until an
                    administrator verifies you again.
                  </p>
                </div>
                <button type="button" class="btn small" (click)="editingId.set(ownId)" i18n>
                  Edit details
                </button>
              </section>
            }
            @if (waiting()) {
              <p class="panel" role="status" i18n>
                Your registration and fee were received. An administrator will review it; buyers
                cannot see you until then.
              </p>
            }
            @if (session.user()?.supplierId; as supplierId) {
              <section class="panel">
                <h2 i18n>My documents</h2>
                <p class="muted" i18n>Only you and administrators can see these.</p>
                <app-documents-panel [supplierId]="supplierId" />
              </section>
            }
            <section class="panel">
              <div class="row spread">
                <h2 i18n>My products</h2>
                <button type="button" class="btn small" (click)="productForm.set({})" i18n>
                  Add a product
                </button>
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
                        <td>
                          <button
                            type="button"
                            class="btn ghost small"
                            (click)="productForm.set({ id: p.id })"
                            i18n
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          } @else {
            <div class="row" role="group" aria-label="Admin sections" i18n-aria-label>
              @for (t of tabs; track t.id) {
                <button
                  type="button"
                  class="chip"
                  [attr.aria-pressed]="current() === t.id"
                  (click)="current.set(t.id)"
                >
                  {{ t.label }}
                </button>
              }
              <button type="button" class="chip" (click)="productForm.set({})" i18n>
                Add product
              </button>
            </div>
            @switch (current()) {
              @case ('users') {
                <app-users-tab />
              }
              @case ('payments') {
                <app-payments-tab [orders]="orders()" (release)="release($event)" />
              }
              @default {
                @if (pending().length) {
                  <section class="panel">
                    <h2 i18n>Waiting for approval ({{ pending().length }})</h2>
                    @for (a of pending(); track a.id) {
                      <div class="ion-margin-top" [attr.data-application]="a.id">
                        <div class="row spread">
                          <div>
                            <strong>{{ a.name }}</strong>
                            <div class="muted">
                              {{ a.city }}, {{ a.country }} · {{ a.contactName }} · {{ a.email }}
                            </div>
                            <div class="muted" i18n>
                              Fee {{ a.fee | currency: a.currency }} paid (simulated),
                              {{ a.reference }}
                            </div>
                          </div>
                          <div class="row">
                            <a
                              class="btn ghost small"
                              routerLink="/messages"
                              [queryParams]="{ supplier: a.id }"
                              i18n
                            >
                              Message
                            </a>
                            <button type="button" class="btn small" (click)="approve(a)" i18n>
                              Verify and onboard
                            </button>
                          </div>
                        </div>
                        <app-documents-panel [supplierId]="a.id" />
                      </div>
                    }
                  </section>
                }
                <section class="panel">
                  <h2 i18n>Manufacturers ({{ list.total() }})</h2>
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
                        @for (s of list.items(); track s.id) {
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
                              <button
                                type="button"
                                class="btn ghost small"
                                (click)="editingId.set(s.id)"
                                i18n
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                class="btn ghost small"
                                (click)="productForm.set({ supplierId: s.id })"
                                i18n
                              >
                                Add product
                              </button>
                              <a
                                class="btn ghost small"
                                routerLink="/messages"
                                [queryParams]="{ supplier: s.id }"
                                i18n
                              >
                                Message
                              </a>
                              <button type="button" class="btn ghost small" (click)="verify(s)">
                                {{ s.verified ? revokeLabel : verifyLabel }}
                              </button>
                              <button
                                type="button"
                                class="btn ghost small"
                                [attr.aria-expanded]="documentsFor() === s.id"
                                (click)="documentsFor.set(documentsFor() === s.id ? null : s.id)"
                                i18n
                              >
                                Documents
                              </button>
                            </td>
                          </tr>
                          @if (documentsFor() === s.id) {
                            <tr>
                              <td colspan="4">
                                <app-documents-panel [supplierId]="s.id" />
                              </td>
                            </tr>
                          }
                        }
                      </tbody>
                    </table>
                  </div>
                  @if (list.failure()) {
                    <p role="alert">
                      {{ list.failure() }}
                      <button type="button" class="btn ghost small" (click)="retry()" i18n>
                        Retry
                      </button>
                    </p>
                  }
                </section>
                <ion-infinite-scroll [disabled]="!list.hasMore()" (ionInfinite)="more($event)">
                  <ion-infinite-scroll-content />
                </ion-infinite-scroll>
              }
            }
          }
        }
      </main>
    </ion-content>
    @if (role() === 'admin' && current() === 'add') {
      <app-add-supplier-form (saved)="added($event)" (cancelled)="current.set('manufacturers')" />
    }
    @if (productForm(); as target) {
      <app-item-form
        [modal]="true"
        [id]="target.id"
        [forSupplier]="target.supplierId"
        (saved)="productSaved()"
        (cancelled)="productForm.set(null)"
      />
    }
    @if (editingId(); as id) {
      <app-add-supplier-form
        [supplierId]="id"
        (saved)="edited()"
        (cancelled)="editingId.set(null)"
      />
    }
  `,
})
export class ConsolePage implements ViewWillEnter {
  protected readonly session = inject(SessionStore);
  private readonly trade = inject(TradeStore);
  private readonly notifier = inject(Notifier);
  private readonly applications = inject(ApplicationStore);
  protected readonly pending = signal<Application[]>([]);
  protected readonly waiting = signal(false);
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
  protected readonly list = new Pager<Supplier>((query) => this.trade.suppliers(query), 20);
  protected readonly documentsFor = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  /** Open while a product is added (no id) or edited. */
  protected readonly productForm = signal<{ id?: string; supplierId?: string } | null>(null);
  protected readonly tabs = [
    { id: 'manufacturers', label: $localize`Manufacturers` },
    { id: 'add', label: $localize`Add manufacturer` },
    { id: 'users', label: $localize`Users` },
    { id: 'payments', label: $localize`Payments` },
  ];
  /** `?tab=users` opens that section. */
  readonly tab = input<string>();
  protected readonly current = linkedSignal(() => this.tab() ?? 'manufacturers');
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
      if (user.role === 'admin') {
        this.pending.set(await this.applications.pending());
        await this.list.refresh();
      } else if (user.supplierId) {
        this.waiting.set((await this.applications.own()).status === 'pending');
        await this.loadProducts(user.supplierId);
      }
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  private async loadProducts(supplierId: string): Promise<void> {
    this.products.set((await this.trade.offers(supplierId, 30)).items);
  }

  protected async productSaved(): Promise<void> {
    this.productForm.set(null);
    const user = this.session.user();
    try {
      // The manufacturer list shows product counts.
      if (user?.role === 'admin') await this.list.refresh();
      else if (user?.supplierId) await this.loadProducts(user.supplierId);
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected async approve(application: Application): Promise<void> {
    try {
      await this.applications.approve(application.id);
      this.pending.update((all) => all.filter((a) => a.id !== application.id));
      await this.list.refresh();
      await this.notifier.show($localize`${application.name} is verified and onboarded.`);
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected async release(order: Order): Promise<void> {
    try {
      const updated = await this.trade.act(order.id, { action: 'payout' });
      this.orders.update((all) => all.map((o) => (o.id === updated.id ? updated : o)));
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected async edited(): Promise<void> {
    this.editingId.set(null);
    if (this.role() === 'admin') await this.list.refresh();
    await this.notifier.show($localize`Changes saved.`);
  }

  protected async added(supplier: Supplier | null): Promise<void> {
    if (!supplier) return;
    this.current.set('manufacturers');
    // New manufacturers come first, so the refreshed list shows it on top.
    await this.list.refresh();
    await this.notifier.show($localize`${supplier.name} was added.`);
  }

  protected retry(): void {
    void (this.list.hasMore() ? this.list.loadMore() : this.list.refresh());
  }

  protected async more(event: InfiniteScrollCustomEvent): Promise<void> {
    await this.list.loadMore();
    await event.target.complete();
  }

  protected async verify(supplier: Supplier): Promise<void> {
    try {
      const updated = await this.trade.setVerification(supplier.id, !supplier.verified);
      this.list.replace(updated);
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }
}
