import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonRouterLinkWithHref,
  NavController,
  ViewWillEnter,
} from '@ionic/angular';
import { CartLine, CartStore, unitPriceFor } from '../../core/data/cart.store';
import { ProductStore } from '../../core/data/product.store';
import { SessionStore } from '../../core/data/session.store';
import { OrderInput, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { DESTINATIONS, imageFor } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';

type Line = CartLine & { sample?: boolean };

/** Checks out the whole cart, one cart product (?only=) or one sample unit (?sample=). */
@Component({
  selector: 'app-checkout',
  imports: [CurrencyPipe, RouterLink, SiteHeader, IonContent, IonHeader, IonRouterLinkWithHref],
  styles: `
    .layout {
      display: grid;
      gap: var(--app-space-3);
      align-items: start;
    }
    @media (min-width: 992px) {
      .layout {
        grid-template-columns: minmax(0, 1fr) 340px;
      }
    }
    h2 {
      margin: 0 0 10px;
      font-size: 1.05rem;
      font-weight: 800;
    }
    .line {
      display: flex;
      align-items: center;
      gap: var(--app-space-3);
      padding: 8px 0;
    }
    .line > div {
      flex: 1;
    }
    fieldset {
      padding: 0;
      border: 0;
      margin: 0;
    }
    .option {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px;
      margin-bottom: 8px;
      border: 1px solid var(--app-border);
      border-radius: 10px;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-wide">
        <h1 class="page-title" i18n>Checkout</h1>
        @if (!session.user()) {
          <div class="panel">
            <p i18n>Sign in to place an order. Your cart is kept.</p>
            <a class="btn" routerLink="/sign-in" [queryParams]="{ returnUrl: '/checkout' }" i18n
              >Sign in</a
            >
          </div>
        } @else if (!lines().length) {
          <div class="panel">
            <p i18n>There is nothing to check out.</p>
            <a class="btn" routerLink="/catalog" i18n>Browse products</a>
          </div>
        } @else {
          <form #form class="layout" (submit)="$event.preventDefault(); place(form)">
            <div>
              <section class="panel">
                <h2 i18n>Delivery address</h2>
                <div class="fields">
                  <label class="field">
                    <span i18n>Company</span>
                    <input name="company" required [value]="session.user()!.company" />
                  </label>
                  <label class="field">
                    <span i18n>Contact person</span>
                    <input name="contact" required [value]="session.user()!.name" />
                  </label>
                  <label class="field">
                    <span i18n>Street address</span>
                    <input name="line1" required autocomplete="address-line1" />
                  </label>
                  <label class="field">
                    <span i18n>City</span>
                    <input name="city" required autocomplete="address-level2" />
                  </label>
                  <label class="field">
                    <span i18n>Postal code</span>
                    <input name="postalCode" required autocomplete="postal-code" />
                  </label>
                  <label class="field">
                    <span i18n>Country</span>
                    <select #to (change)="cart.setDestination(to.value)">
                      @for (d of destinations; track d) {
                        <option [value]="d" [selected]="d === cart.destination()">{{ d }}</option>
                      }
                    </select>
                  </label>
                </div>
              </section>
              <section class="panel">
                <fieldset>
                  <legend><h2 i18n>Shipping method</h2></legend>
                  @for (s of shipping; track s.id) {
                    <label class="option">
                      <input
                        type="radio"
                        name="shipping"
                        [value]="s.id"
                        [checked]="method() === s.id"
                        (change)="method.set(s.id)"
                      />
                      <span>{{ s.label }}</span>
                    </label>
                  }
                </fieldset>
              </section>
              <section class="panel">
                <fieldset>
                  <legend><h2 i18n>Payment method</h2></legend>
                  <label class="option">
                    <input type="radio" name="payment" value="bank" checked />
                    <span i18n>Bank transfer (T/T)</span>
                  </label>
                  <label class="option">
                    <input type="radio" name="payment" value="card" />
                    <span i18n>Business card</span>
                  </label>
                  <label class="option">
                    <input type="radio" name="payment" value="credit" />
                    <span i18n>Letter of credit</span>
                  </label>
                </fieldset>
                <p class="muted" i18n>
                  Demonstration only: no card or bank details are asked for and no money moves.
                </p>
              </section>
            </div>

            <section class="panel">
              <h2 i18n>Order summary</h2>
              @for (line of lines(); track line.productId) {
                <div class="line">
                  <img class="thumb" [src]="line.image" alt="" />
                  <div>
                    {{ line.name }}
                    <div class="muted">
                      {{ line.quantity }} {{ line.unit }} × {{ unit(line) | currency: 'USD' }}
                      @if (line.sample) {
                        <span i18n>(sample)</span>
                      }
                    </div>
                  </div>
                </div>
              }
              <p class="row spread">
                <span i18n>Goods</span><strong>{{ goods() | currency: 'USD' }}</strong>
              </p>
              <p class="muted" i18n>
                Freight is added per supplier when the order is created. Duties and taxes are
                excluded.
              </p>
              @if (failure()) {
                <p role="alert">{{ failure() }}</p>
              }
              <button type="submit" class="btn block" [disabled]="busy()" i18n>Place order</button>
            </section>
          </form>
        }
      </main>
    </ion-content>
  `,
})
export class CheckoutPage implements ViewWillEnter {
  readonly only = input<string>();
  readonly sample = input<string>();

  protected readonly cart = inject(CartStore);
  protected readonly session = inject(SessionStore);
  private readonly products = inject(ProductStore);
  private readonly trade = inject(TradeStore);
  private readonly notifier = inject(Notifier);
  private readonly nav = inject(NavController);

  protected readonly destinations = DESTINATIONS;
  protected readonly shipping = [
    { id: 'sea', label: $localize`Sea freight · about 28 days · $120 + 2% of goods` },
    { id: 'air', label: $localize`Air freight · about 9 days · $180 + 6% of goods` },
    { id: 'express', label: $localize`Express courier · about 4 days · $60 + 12% of goods` },
  ] as const;
  protected readonly method = signal<OrderInput['shippingMethod']>('sea');
  private readonly sampleLine = signal<Line | null>(null);
  protected readonly busy = signal(false);
  protected readonly failure = signal('');

  protected readonly lines = computed<Line[]>(() => {
    if (this.sample()) return this.sampleLine() ? [this.sampleLine()!] : [];
    const only = this.only();
    return this.cart.lines().filter((l) => !only || l.productId === only);
  });
  protected readonly goods = computed(() =>
    this.lines().reduce((sum, line) => sum + this.unit(line) * line.quantity, 0),
  );

  protected unit(line: Line): number {
    return line.sample ? line.price : unitPriceFor(line, line.quantity);
  }

  async ionViewWillEnter(): Promise<void> {
    this.failure.set('');
    this.sampleLine.set(null);
    await this.cart.load();
    const id = this.sample();
    if (!id) return;
    try {
      const p = await this.products.get(id);
      this.sampleLine.set({
        productId: p.id,
        name: p.headline ?? p.name,
        image: imageFor(p),
        supplierName: p.supplierName,
        unit: p.unit,
        currency: p.currency,
        price: p.samplePrice ?? p.price,
        moq: 1,
        tiers: [],
        shipsTo: p.shipsTo ?? [],
        quantity: 1,
        sample: true,
      });
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  protected async place(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    const address = {
      company: value('company'),
      contact: value('contact'),
      line1: value('line1'),
      city: value('city'),
      postalCode: value('postalCode'),
    };
    if (Object.values(address).some((v) => !v)) {
      this.failure.set($localize`Complete the delivery address.`);
      return;
    }
    this.busy.set(true);
    this.failure.set('');
    try {
      const lines = this.lines();
      await this.trade.placeOrder({
        destination: this.cart.destination(),
        address,
        shippingMethod: this.method(),
        paymentMethod: value('payment') as OrderInput['paymentMethod'],
        lines: lines.map(({ productId, quantity, sample }) => ({ productId, quantity, sample })),
      });
      if (!this.sample()) for (const line of lines) await this.cart.remove(line.productId);
      await this.notifier.show($localize`Order placed. Pay to start production.`);
      await this.nav.navigateForward('/orders');
    } catch (error) {
      this.failure.set(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
