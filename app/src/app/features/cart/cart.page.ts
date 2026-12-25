import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonRouterLink,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  NavController,
} from '@ionic/angular';
import { CartStore, unitPriceFor } from '../../core/data/cart.store';
import { SessionStore } from '../../core/data/session.store';
import { TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { DESTINATIONS } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';

@Component({
  selector: 'app-cart',
  imports: [
    CurrencyPipe,
    RouterLink,
    IonButton,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonRouterLink,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--app-space-3);
      padding: var(--app-space-3) 0;
      border-top: 1px solid var(--app-border);
    }
    img {
      width: 72px;
      height: 54px;
      border-radius: 10px;
      object-fit: cover;
    }
    .name {
      flex: 1 1 180px;
    }
    ion-input {
      width: 110px;
    }
    h2 {
      font-size: 1.05rem;
      font-weight: 700;
    }
  `,
  template: `
    <ion-header>
      <ion-toolbar><ion-title i18n>Cart</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-column ion-padding">
        @if (!cart.count()) {
          <div class="empty">
            <ion-icon name="cart-outline" aria-hidden="true" />
            <p i18n>Your cart is empty.</p>
            <ion-button routerLink="/catalog" i18n>Browse products</ion-button>
          </div>
        } @else {
          @for (group of cart.groups(); track group.supplier) {
            <section class="card rise">
              <h2 i18n>Shipment from {{ group.supplier }}</h2>
              @for (line of group.lines; track line.productId) {
                <div class="line">
                  <img [src]="line.image" alt="" width="72" height="54" />
                  <div class="name">
                    <a [routerLink]="['/catalog', line.productId]">{{ line.name }}</a>
                    <div class="muted">
                      {{ price(line, line.quantity) | currency: line.currency }} / {{ line.unit }}
                    </div>
                    @if (!line.shipsTo.includes(cart.destination())) {
                      <div role="alert" i18n>Does not ship to {{ cart.destination() }}.</div>
                    }
                  </div>
                  <ion-input
                    type="number"
                    fill="outline"
                    [label]="'Qty (min ' + line.moq + ')'"
                    labelPlacement="stacked"
                    [value]="line.quantity"
                    (ionChange)="setQuantity(line.productId, $event)"
                  />
                  <strong>{{
                    price(line, line.quantity) * line.quantity | currency: line.currency
                  }}</strong>
                  <ion-button
                    fill="clear"
                    color="danger"
                    (click)="cart.remove(line.productId)"
                    i18n
                  >
                    Remove
                  </ion-button>
                </div>
              }
            </section>
          }

          <section class="card">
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
            <p class="row spread">
              <span i18n>Goods total</span>
              <strong class="price">{{ cart.total() | currency: 'USD' }}</strong>
            </p>
            <p class="muted" i18n>
              Shipping, duties and taxes are not included. No payment is collected in this preview.
            </p>
            @if (failure()) {
              <p role="alert">{{ failure() }}</p>
            }
            @if (session.user()) {
              <ion-button
                expand="block"
                [disabled]="busy() || cart.blocked().length > 0"
                (click)="place()"
                i18n
              >
                Place order
              </ion-button>
            } @else {
              <ion-button
                expand="block"
                routerLink="/sign-in"
                [queryParams]="{ returnUrl: '/cart' }"
                i18n
              >
                Sign in to order
              </ion-button>
            }
          </section>
        }
      </div>
    </ion-content>
  `,
})
export class CartPage {
  protected readonly cart = inject(CartStore);
  protected readonly session = inject(SessionStore);
  private readonly trade = inject(TradeStore);
  private readonly notifier = inject(Notifier);
  private readonly nav = inject(NavController);

  protected readonly destinations = DESTINATIONS;
  protected readonly price = unitPriceFor;
  protected readonly busy = signal(false);
  protected readonly failure = signal('');

  protected setQuantity(id: string, event: Event): void {
    const input = event.target as HTMLIonInputElement;
    void this.cart.setQuantity(id, Number(input.value)).then(() => {
      // The store may have raised the value to the minimum; show what it kept.
      input.value = this.cart.lines().find((l) => l.productId === id)?.quantity;
    });
  }

  protected async place(): Promise<void> {
    this.busy.set(true);
    this.failure.set('');
    try {
      await this.trade.placeOrder({
        destination: this.cart.destination(),
        lines: this.cart.lines().map(({ productId, quantity }) => ({ productId, quantity })),
      });
      await this.cart.clear();
      await this.notifier.show($localize`Order placed.`);
      await this.nav.navigateForward('/orders');
    } catch (error) {
      this.failure.set(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
