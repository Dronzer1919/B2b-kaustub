import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { Order } from '../../core/data/trade.store';

type State = 'awaiting' | 'held' | 'due' | 'paidOut' | 'cancelled';

const stateOf = (order: Order): State => {
  if (order.status === 'pending_payment') return 'awaiting';
  if (order.status === 'cancelled') return 'cancelled';
  if (order.status !== 'completed') return 'held';
  return order.paidOut ? 'paidOut' : 'due';
};

/** Where the money of each order stands. */
@Component({
  selector: 'app-payments-tab',
  imports: [CurrencyPipe, DatePipe],
  styles: `
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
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
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
      font-weight: 800;
    }
  `,
  template: `
    <div class="stats">
      @for (s of summary(); track s.state) {
        <div class="panel">
          <strong>{{ s.amount | currency: 'USD' }}</strong>
          <span>{{ labels[s.state] }} ({{ s.count }})</span>
        </div>
      }
    </div>
    <section class="panel">
      <h2 i18n>Payments</h2>
      @if (orders().length) {
        <div class="table-scroll">
          <table class="data">
            <thead>
              <tr>
                <th i18n>Order</th>
                <th i18n>Buyer and supplier</th>
                <th i18n>Amount</th>
                <th i18n>Method</th>
                <th i18n>Payment</th>
                <th><span class="sr-only" i18n>Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (o of orders(); track o.id) {
                <tr>
                  <td>
                    {{ o.id }}
                    <div class="muted">{{ o.createdAt | date: 'mediumDate' }}</div>
                  </td>
                  <td>
                    {{ o.buyerName }}
                    <div class="muted">{{ o.supplierName }}</div>
                  </td>
                  <td>{{ o.total | currency: o.currency }}</td>
                  <td>{{ methods[o.paymentMethod] ?? o.paymentMethod }}</td>
                  <td>
                    <span class="pill" [class.good]="state(o) === 'paidOut'">{{
                      labels[state(o)]
                    }}</span>
                  </td>
                  <td>
                    @if (state(o) === 'due') {
                      <button type="button" class="btn small" (click)="release.emit(o)" i18n>
                        Release payout
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="muted" i18n>No orders yet.</p>
      }
      <p class="muted" i18n>Payments are simulated. Covers the 200 newest orders.</p>
    </section>
  `,
})
export class PaymentsTab {
  readonly orders = input.required<Order[]>();
  readonly release = output<Order>();

  protected readonly state = stateOf;
  protected readonly labels: Record<State, string> = {
    awaiting: $localize`Awaiting payment`,
    held: $localize`Held by platform`,
    due: $localize`Payout due`,
    paidOut: $localize`Paid out`,
    cancelled: $localize`Cancelled`,
  };
  protected readonly methods: Record<string, string> = {
    bank: $localize`Bank transfer`,
    card: $localize`Card`,
    credit: $localize`Credit terms`,
  };
  protected readonly summary = computed(() =>
    (['awaiting', 'held', 'due', 'paidOut'] as const).map((state) => {
      const matching = this.orders().filter((o) => stateOf(o) === state);
      return { state, count: matching.length, amount: matching.reduce((s, o) => s + o.total, 0) };
    }),
  );
}
