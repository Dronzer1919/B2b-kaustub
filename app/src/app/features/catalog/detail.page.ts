import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonRouterLink,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { CartStore, unitPriceFor } from '../../core/data/cart.store';
import { Product, ProductStore } from '../../core/data/product.store';
import { RecentStore } from '../../core/data/recent.store';
import { SessionStore } from '../../core/data/session.store';
import { TradeStore } from '../../core/data/trade.store';
import { AppError, asAppError } from '../../core/http/app-error';
import { ShareService } from '../../core/platform/share.service';
import { DESTINATIONS, imageFor } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-detail',
  imports: [
    CurrencyPipe,
    RouterLink,
    StateView,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonRouterLink,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--app-space-4);
      align-items: start;
    }
    @media (min-width: 800px) {
      .layout {
        grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
      }
    }
    img {
      display: block;
      width: 100%;
      height: auto;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: var(--app-radius);
      margin-bottom: var(--app-space-4);
    }
    h1 {
      font-size: 1.6rem;
      font-weight: 800;
      margin: 0 0 8px;
    }
    .big {
      font-size: 2rem;
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 8px var(--app-space-4);
      margin: 0;
    }
    dd {
      margin: 0;
      font-weight: 600;
    }
    .stepper ion-input {
      max-width: 140px;
      text-align: center;
    }
  `,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/catalog" />
        </ion-buttons>
        <ion-title i18n>Product</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="share()" [disabled]="!product()" i18n>Share</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-wide">
        @if (product(); as p) {
          <div class="layout rise">
            <div>
              <img [src]="image(p)" [alt]="p.headline ?? p.name" width="400" height="300" />
              <section class="card">
                <h2 i18n>Details</h2>
                <p>{{ p.description }}</p>
                <dl>
                  @for (a of p.attributes ?? []; track a.label) {
                    <dt class="muted">{{ a.label }}</dt>
                    <dd>{{ a.value }}</dd>
                  }
                  <dt class="muted" i18n>Lead time</dt>
                  <dd i18n>
                    {p.leadTimeDays, plural, =1 {1 day} other {{{ p.leadTimeDays }} days}}
                  </dd>
                  <dt class="muted" i18n>Ships to</dt>
                  <dd>{{ p.shipsTo?.join(', ') }}</dd>
                </dl>
              </section>
            </div>

            <div>
              <section class="card">
                <h1>{{ p.headline ?? p.name }}</h1>
                @if (p.headline) {
                  <p class="muted">{{ p.name }}</p>
                }
                <p>
                  <strong class="price big">{{ p.price | currency: p.currency }}</strong>
                  <span class="muted" i18n> per {{ p.unit }} · MOQ {{ p.moq }}</span>
                </p>
                @if (discounts().length) {
                  <div class="row">
                    @for (tier of discounts(); track tier.minQty) {
                      <button type="button" class="chip" (click)="setQuantity(tier.minQty)">
                        {{ tier.minQty }}+ : {{ tier.unitPrice | currency: p.currency }}
                      </button>
                    }
                  </div>
                }

                <div class="row stepper ion-margin-top">
                  <ion-button
                    fill="outline"
                    aria-label="Decrease quantity"
                    i18n-aria-label
                    [disabled]="quantity() <= p.moq"
                    (click)="setQuantity(quantity() - p.moq)"
                    >−</ion-button
                  >
                  <ion-input
                    type="number"
                    fill="outline"
                    aria-label="Quantity"
                    i18n-aria-label
                    [value]="quantity()"
                    (ionChange)="setQuantity(+($event.detail.value ?? 0))"
                  />
                  <ion-button
                    fill="outline"
                    aria-label="Increase quantity"
                    i18n-aria-label
                    (click)="setQuantity(quantity() + p.moq)"
                    >+</ion-button
                  >
                </div>
                <p role="status">
                  <span class="muted" i18n>Subtotal</span>
                  <strong> {{ subtotal() | currency: p.currency }}</strong>
                </p>

                <ion-select
                  label="Deliver to"
                  i18n-label
                  labelPlacement="stacked"
                  fill="outline"
                  interface="popover"
                  [value]="cart.destination()"
                  (ionChange)="cart.setDestination($event.detail.value)"
                >
                  @for (d of destinations; track d) {
                    <ion-select-option [value]="d">{{ d }}</ion-select-option>
                  }
                </ion-select>
                @if (!eligible()) {
                  <p role="alert" i18n>This supplier does not ship to {{ cart.destination() }}.</p>
                }

                <ion-button expand="block" [disabled]="!eligible()" (click)="addToCart(p)" i18n>
                  Add to cart
                </ion-button>
                <ion-button
                  expand="block"
                  fill="outline"
                  [disabled]="!eligible()"
                  [attr.aria-expanded]="quoting()"
                  (click)="quoting.set(!quoting())"
                  i18n
                >
                  Request a quote
                </ion-button>

                @if (quoting()) {
                  @if (session.user()) {
                    <div class="rise">
                      <ion-input
                        #date
                        type="date"
                        fill="outline"
                        label="Needed by (optional)"
                        i18n-label
                        labelPlacement="stacked"
                      />
                      <ion-textarea
                        #note
                        class="ion-margin-vertical"
                        fill="outline"
                        label="Message to supplier"
                        i18n-label
                        labelPlacement="stacked"
                        [autoGrow]="true"
                        [maxlength]="500"
                      />
                      @if (problem()) {
                        <p role="alert">{{ problem() }}</p>
                      }
                      <ion-button
                        expand="block"
                        [disabled]="busy()"
                        (click)="requestQuote(p, date.value, note.value)"
                        i18n
                      >
                        Send request
                      </ion-button>
                    </div>
                  } @else {
                    <ion-button
                      expand="block"
                      fill="clear"
                      routerLink="/sign-in"
                      [queryParams]="{ returnUrl: '/catalog/' + p.id }"
                      i18n
                    >
                      Sign in to request a quote
                    </ion-button>
                  }
                }
                @if (mine()) {
                  <ion-button expand="block" [routerLink]="['/item', p.id, 'edit']" i18n>
                    Edit product
                  </ion-button>
                }
              </section>

              <section class="card">
                <div class="row spread">
                  <strong>{{ p.supplierName }}</strong>
                  @if (p.verified) {
                    <span class="pill good" i18n>Verified</span>
                  }
                </div>
                <p class="muted">
                  {{ p.supplierCountry }}
                  @if (p.rating) {
                    · <span class="stars">★ {{ p.rating }}</span>
                  }
                </p>
                @if (p.supplierId) {
                  <ion-button fill="clear" [routerLink]="['/suppliers', p.supplierId]" i18n>
                    View supplier profile
                  </ion-button>
                }
              </section>
            </div>
          </div>
        } @else if (failure(); as error) {
          <app-state-view
            [state]="error.kind === 'offline' ? 'offline' : 'error'"
            [message]="error.message"
            (retry)="load()"
          />
        } @else {
          <app-state-view state="loading" />
        }
      </div>
    </ion-content>
  `,
})
export class DetailPage implements ViewWillEnter {
  readonly id = input.required<string>();

  protected readonly cart = inject(CartStore);
  protected readonly session = inject(SessionStore);
  private readonly products = inject(ProductStore);
  private readonly recent = inject(RecentStore);
  private readonly trade = inject(TradeStore);
  private readonly shareService = inject(ShareService);
  private readonly notifier = inject(Notifier);

  protected readonly destinations = DESTINATIONS;
  protected readonly image = imageFor;
  protected readonly product = signal<Product | null>(null);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly quantity = signal(1);
  protected readonly quoting = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly mine = computed(() => {
    const user = this.session.user();
    return !!user && this.product()?.ownerId === user.id;
  });
  /** The first tier is the headline price, so only the cheaper ones are listed. */
  protected readonly discounts = computed(() => (this.product()?.tiers ?? []).slice(1));
  protected readonly eligible = computed(
    () => !!this.product()?.shipsTo?.includes(this.cart.destination()),
  );
  protected readonly subtotal = computed(() => {
    const product = this.product();
    return product ? unitPriceFor(product, this.quantity()) * this.quantity() : 0;
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    const id = this.id();
    this.failure.set(null);
    try {
      const product = await this.products.get(id);
      if (id !== this.id()) return;
      this.product.set(product);
      this.quantity.set(product.moq);
      void this.recent.add(product);
    } catch (error) {
      this.failure.set(asAppError(error));
    }
  }

  protected setQuantity(value: number): void {
    const moq = this.product()?.moq ?? 1;
    this.quantity.set(Math.max(moq, Math.floor(value) || moq));
  }

  protected async addToCart(product: Product): Promise<void> {
    await this.cart.add(product, imageFor(product), this.quantity());
    await this.notifier.show($localize`Added to cart.`);
  }

  protected async requestQuote(
    product: Product,
    date: unknown,
    note: string | null | undefined,
  ): Promise<void> {
    this.busy.set(true);
    this.problem.set('');
    try {
      await this.trade.requestQuote({
        productId: product.id,
        quantity: this.quantity(),
        destination: this.cart.destination(),
        targetDate: typeof date === 'string' && date ? date : null,
        message: note ?? '',
      });
      this.quoting.set(false);
      await this.notifier.show($localize`Request sent. Find it under Quote requests.`);
    } catch (error) {
      this.problem.set(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async share(): Promise<void> {
    const product = this.product();
    if (!product) return;
    const outcome = await this.shareService.share(product.name, `/catalog/${product.id}`);
    if (outcome === 'shared') return;
    await this.notifier.show(
      outcome === 'copied' ? $localize`Link copied.` : $localize`The link was not shared.`,
    );
  }
}
