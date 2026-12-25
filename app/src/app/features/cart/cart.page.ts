import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref } from '@ionic/angular';
import { CartStore, unitPriceFor } from '../../core/data/cart.store';
import { SiteHeader } from '../../layout/site-header';
import { DESTINATIONS } from '../../shared/brand';

@Component({
  selector: 'app-cart',
  imports: [CurrencyPipe, RouterLink, SiteHeader, IonContent, IonHeader, IonRouterLinkWithHref],
  styles: `
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--app-space-3);
      padding: var(--app-space-3) 0;
      border-top: 1px solid var(--app-border);
    }
    .name {
      flex: 1 1 200px;
    }
    .name a {
      color: inherit;
    }
    input[type='number'] {
      width: 100px;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 1.05rem;
      font-weight: 700;
    }
    .empty {
      text-align: center;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-column ion-padding">
        <h1 class="page-title" i18n>Cart</h1>
        @if (!cart.count()) {
          <div class="panel empty">
            <p i18n>Your cart is empty.</p>
            <a class="btn" routerLink="/catalog" i18n>Browse products</a>
          </div>
        } @else {
          @for (group of cart.groups(); track group.supplier) {
            <section class="panel">
              <h2 i18n>Shipment from {{ group.supplier }}</h2>
              @for (line of group.lines; track line.productId) {
                <div class="line">
                  <img class="thumb" [src]="line.image" alt="" />
                  <div class="name">
                    <a [routerLink]="['/catalog', line.productId]">{{ line.name }}</a>
                    <div class="muted">
                      {{ price(line, line.quantity) | currency: line.currency }} / {{ line.unit }}
                    </div>
                    @if (!line.shipsTo.includes(cart.destination())) {
                      <div role="alert" i18n>Does not ship to {{ cart.destination() }}.</div>
                    }
                  </div>
                  <input
                    #qty
                    class="input"
                    type="number"
                    [attr.aria-label]="'Quantity, minimum ' + line.moq"
                    [value]="line.quantity"
                    (change)="setQuantity(line.productId, qty)"
                  />
                  <strong>{{
                    price(line, line.quantity) * line.quantity | currency: line.currency
                  }}</strong>
                  <button type="button" class="link" (click)="cart.remove(line.productId)" i18n>
                    Remove
                  </button>
                </div>
              }
            </section>
          }
          <section class="panel">
            <label class="field">
              <span i18n>Deliver to</span>
              <select #to (change)="cart.setDestination(to.value)">
                @for (d of destinations; track d) {
                  <option [value]="d" [selected]="d === cart.destination()">{{ d }}</option>
                }
              </select>
            </label>
            <p class="row spread">
              <span i18n>Goods total</span>
              <strong class="price">{{ cart.total() | currency: 'USD' }}</strong>
            </p>
            @if (cart.blocked().length) {
              <p role="alert" i18n>Remove the items that cannot be delivered to continue.</p>
            } @else {
              <a class="btn block" routerLink="/checkout" i18n>Proceed to checkout</a>
            }
          </section>
        }
      </main>
    </ion-content>
  `,
})
export class CartPage {
  protected readonly cart = inject(CartStore);
  protected readonly destinations = DESTINATIONS;
  protected readonly price = unitPriceFor;

  protected setQuantity(id: string, input: HTMLInputElement): void {
    void this.cart.setQuantity(id, Number(input.value)).then(() => {
      // The store may have raised the value to the minimum; show what it kept.
      input.value = String(this.cart.lines().find((l) => l.productId === id)?.quantity ?? '');
    });
  }
}
