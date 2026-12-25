import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref, ViewWillEnter } from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { Order, OrderAction, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { photo } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';
import { StateView } from '../../shared/ui/state-view';

const STEPS = ['pending_payment', 'paid', 'confirmed', 'shipped', 'completed'] as const;

@Component({
  selector: 'app-orders',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    SiteHeader,
    StateView,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
  ],
  styles: `
    .steps {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 4px;
      padding: 0;
      margin: 12px 0;
      list-style: none;
      font-size: 0.75rem;
      text-align: center;
    }
    .steps li {
      padding-top: 8px;
      border-top: 4px solid var(--app-border);
      color: var(--app-muted);
    }
    .steps li.done {
      border-color: var(--ion-color-primary);
      color: inherit;
      font-weight: 700;
    }
    .line {
      display: flex;
      align-items: center;
      gap: var(--app-space-3);
      padding: 6px 0;
    }
    .line > div {
      flex: 1;
    }
    details {
      margin: 8px 0;
      font-size: 0.85rem;
    }
    form {
      display: grid;
      gap: 8px;
      max-width: 420px;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-column ion-padding">
        <h1 class="page-title" i18n>Orders</h1>
        @if (!session.user()) {
          <div class="panel">
            <p i18n>Sign in to see your orders.</p>
            <a class="btn" routerLink="/sign-in" [queryParams]="{ returnUrl: '/orders' }" i18n
              >Sign in</a
            >
          </div>
        } @else if (failure()) {
          <app-state-view state="error" [message]="failure()" (retry)="load()" />
        } @else if (!orders()) {
          <app-state-view state="loading" />
        } @else {
          <div class="row">
            @for (f of filters; track f.value) {
              <button
                type="button"
                class="chip"
                [attr.aria-pressed]="filter() === f.value"
                (click)="filter.set(f.value)"
              >
                {{ f.label }}
              </button>
            }
          </div>
          @for (o of shown(); track o.id) {
            <article class="panel ion-margin-top" [attr.data-order]="o.id">
              <div class="row spread">
                <strong i18n>Order {{ o.id }}</strong>
                <span class="pill" [class.good]="o.status === 'completed'">{{
                  labels[o.status]
                }}</span>
              </div>
              <p class="muted">
                {{ o.createdAt | date: 'medium' }} ·
                {{ role() === 'buyer' ? o.supplierName : o.buyerName }} → {{ o.destination }}
              </p>
              @if (o.status !== 'cancelled') {
                <ol class="steps">
                  @for (step of steps; track step; let i = $index) {
                    <li [class.done]="i <= steps.indexOf($any(o.status))">{{ labels[step] }}</li>
                  }
                </ol>
              }
              @for (line of o.lines; track $index) {
                <div class="line">
                  <img class="thumb" [src]="photo(line.image)" alt="" />
                  <div>
                    {{ line.name }}
                    <div class="muted">
                      {{ line.quantity }} {{ line.unit }} ×
                      {{ line.unitPrice | currency: o.currency }}
                      @if (line.sample) {
                        <span i18n>(sample)</span>
                      }
                    </div>
                  </div>
                  <span>{{ line.unitPrice * line.quantity | currency: o.currency }}</span>
                </div>
              }
              <p class="row spread">
                <span i18n
                  >Goods {{ o.goodsTotal | currency: o.currency }} + freight
                  {{ o.shippingFee | currency: o.currency }} ({{ o.shippingMethod }})</span
                >
                <strong class="price">{{ o.total | currency: o.currency }}</strong>
              </p>
              @if (o.tracking) {
                <p i18n>Tracking number: {{ o.tracking }}</p>
              }
              <details>
                <summary i18n>Timeline and delivery details</summary>
                @if (o.address; as a) {
                  <p>
                    {{ a.company }}, {{ a.contact }}, {{ a.line1 }}, {{ a.city }} {{ a.postalCode }}
                  </p>
                }
                @for (e of o.events; track $index) {
                  <p class="muted">{{ e.at | date: 'short' }} · {{ e.note }}</p>
                }
              </details>

              <div class="row">
                @if (role() === 'buyer') {
                  @switch (o.status) {
                    @case ('pending_payment') {
                      <button
                        type="button"
                        class="btn"
                        [disabled]="busy()"
                        (click)="act(o, 'pay')"
                        i18n
                      >
                        Pay now (simulated)
                      </button>
                      <button type="button" class="btn ghost" (click)="act(o, 'cancel')" i18n>
                        Cancel order
                      </button>
                    }
                    @case ('shipped') {
                      <button
                        type="button"
                        class="btn"
                        [disabled]="busy()"
                        (click)="act(o, 'receive')"
                        i18n
                      >
                        Confirm receipt
                      </button>
                    }
                  }
                } @else if (role() === 'supplier') {
                  @if (o.status === 'paid') {
                    <button
                      type="button"
                      class="btn"
                      [disabled]="busy()"
                      (click)="act(o, 'confirm')"
                      i18n
                    >
                      Confirm order
                    </button>
                  } @else if (o.status === 'confirmed') {
                    <input
                      #tracking
                      class="input"
                      placeholder="Tracking number"
                      i18n-placeholder
                      aria-label="Tracking number"
                      i18n-aria-label
                    />
                    <button
                      type="button"
                      class="btn"
                      [disabled]="busy()"
                      (click)="act(o, 'ship', { tracking: tracking.value })"
                      i18n
                    >
                      Mark as shipped
                    </button>
                  }
                } @else if (o.status === 'completed' && !o.paidOut) {
                  <button type="button" class="btn" (click)="act(o, 'payout')" i18n>
                    Release payout
                  </button>
                }
                @if (o.paidOut) {
                  <span class="pill good" i18n>Supplier paid out</span>
                }
              </div>

              @if (role() === 'buyer' && o.status === 'completed' && !o.reviewed) {
                <form
                  class="ion-margin-top"
                  (submit)="
                    $event.preventDefault();
                    act(o, 'review', { rating: +rating.value, comment: comment.value })
                  "
                >
                  <label class="field">
                    <span i18n>Rating</span>
                    <select #rating>
                      <option value="5">★★★★★</option>
                      <option value="4">★★★★</option>
                      <option value="3">★★★</option>
                      <option value="2">★★</option>
                      <option value="1">★</option>
                    </select>
                  </label>
                  <label class="field">
                    <span i18n>Review</span>
                    <textarea #comment rows="2" maxlength="300"></textarea>
                  </label>
                  <button type="submit" class="btn ghost" i18n>Submit review</button>
                </form>
              }
            </article>
          } @empty {
            <div class="panel ion-margin-top">
              <p i18n>No orders here yet.</p>
              <a class="btn" routerLink="/catalog" i18n>Browse products</a>
            </div>
          }
        }
      </main>
    </ion-content>
  `,
})
export class OrdersPage implements ViewWillEnter {
  protected readonly session = inject(SessionStore);
  private readonly trade = inject(TradeStore);
  private readonly notifier = inject(Notifier);

  protected readonly steps = STEPS;
  protected readonly photo = photo;
  protected readonly labels: Record<Order['status'], string> = {
    pending_payment: $localize`Awaiting payment`,
    paid: $localize`Paid`,
    confirmed: $localize`In production`,
    shipped: $localize`Shipped`,
    completed: $localize`Completed`,
    cancelled: $localize`Cancelled`,
  };
  protected readonly filters: { value: Order['status'] | null; label: string }[] = [
    { value: null, label: $localize`All` },
    ...STEPS.map((value) => ({ value, label: this.labels[value] })),
  ];
  protected readonly filter = signal<Order['status'] | null>(null);
  protected readonly orders = signal<Order[] | null>(null);
  protected readonly shown = computed(() =>
    (this.orders() ?? []).filter((o) => !this.filter() || o.status === this.filter()),
  );
  protected readonly role = computed(() => this.session.user()?.role);
  protected readonly failure = signal('');
  protected readonly busy = signal(false);

  ionViewWillEnter(): void {
    this.orders.set(null);
    this.filter.set(null);
    if (this.session.user()) void this.load();
  }

  protected async load(): Promise<void> {
    this.failure.set('');
    try {
      this.orders.set(await this.trade.orders());
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  protected async act(
    order: Order,
    action: OrderAction,
    extra: { tracking?: string; rating?: number; comment?: string } = {},
  ): Promise<void> {
    this.busy.set(true);
    try {
      const updated = await this.trade.act(order.id, { action, ...extra });
      this.orders.update((all) => (all ?? []).map((o) => (o.id === updated.id ? updated : o)));
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
