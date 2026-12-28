import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonRouterLinkWithHref, NavController } from '@ionic/angular';
import { CartStore } from '../core/data/cart.store';
import { NO_FILTERS, ProductStore } from '../core/data/product.store';
import { SessionStore } from '../core/data/session.store';
import { BRAND, DESTINATIONS } from '../shared/brand';

/** The marketplace header: search, delivery country and account links. */
@Component({
  selector: 'app-site-header',
  imports: [RouterLink, IonRouterLinkWithHref],
  styles: `
    :host {
      display: block;
      padding-top: var(--ion-safe-area-top, 0);
      background: var(--app-surface);
      border-bottom: 1px solid var(--app-border);
      color: var(--ion-text-color, #111);
    }
    .inner {
      max-width: var(--app-wide-width);
      margin: 0 auto;
      padding: 0 var(--app-space-4);
    }
    .top,
    .links,
    nav {
      display: flex;
      align-items: center;
    }
    .top {
      gap: var(--app-space-4);
      min-height: 64px;
    }
    a:not(.btn) {
      color: inherit;
      text-decoration: none;
    }
    .logo {
      color: var(--ion-color-primary);
      font-size: 1.35rem;
      font-weight: 900;
    }
    form {
      display: flex;
      flex: 1;
      min-width: 0;
      padding: 3px;
      border: 2px solid var(--ion-color-primary);
      border-radius: 999px;
    }
    input {
      flex: 1;
      min-width: 0;
      padding: 0 14px;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      outline: 0;
    }
    form:focus-within {
      outline: 2px solid var(--ion-color-primary);
      outline-offset: 2px;
    }
    .links {
      gap: var(--app-space-4);
      font-size: 0.85rem;
      white-space: nowrap;
    }
    select {
      max-width: 140px;
      border: 0;
      background: var(--app-surface);
      color: inherit;
      font: inherit;
      font-weight: 700;
    }
    .badge {
      display: inline-block;
      min-width: 18px;
      border-radius: 999px;
      background: var(--ion-color-primary);
      color: var(--ion-color-primary-contrast);
      font-size: 0.72rem;
      text-align: center;
    }
    nav {
      gap: var(--app-space-5);
      min-height: 40px;
      overflow-x: auto;
      font-size: 0.88rem;
      font-weight: 600;
      white-space: nowrap;
    }
    nav .end {
      margin-left: auto;
    }
    @media (max-width: 991px) {
      .links,
      .logo span {
        display: none;
      }
      form button {
        display: none;
      }
      .top {
        min-height: 56px;
      }
    }
  `,
  template: `
    <div class="inner">
      <div class="top">
        <a class="logo" routerLink="/home" [attr.aria-label]="brand"
          >⚓ <span>{{ brand }}</span></a
        >
        <form role="search" (submit)="search($event, query.value)">
          <input
            #query
            type="search"
            [value]="products.filters().q"
            (input)="typed(query.value)"
            placeholder="What are you looking for?"
            i18n-placeholder
            aria-label="Search products"
            i18n-aria-label
          />
          <button type="submit" class="btn small" i18n>Search</button>
        </form>
        <div class="links">
          <label
            ><span i18n>Deliver to:</span>
            <select #to (change)="cart.setDestination(to.value)">
              @for (d of destinations; track d) {
                <option [value]="d" [selected]="d === cart.destination()">{{ d }}</option>
              }
            </select>
          </label>
          <a routerLink="/messages" i18n>Messages</a>
          <a routerLink="/orders" i18n>Orders</a>
          <a routerLink="/cart"
            ><span i18n>Cart</span>
            @if (cart.count()) {
              <span class="badge">{{ cart.count() }}</span>
            }
          </a>
          @if (session.user(); as user) {
            <a routerLink="/account"
              ><strong>{{ user.name }}</strong></a
            >
          } @else {
            <a routerLink="/sign-in" i18n>Sign in</a>
            <a class="btn small" routerLink="/register" i18n>Create account</a>
          }
        </div>
      </div>
      <nav aria-label="Marketplace" i18n-aria-label>
        <a routerLink="/catalog" (click)="browseAll()" i18n>All products</a>
        <a routerLink="/suppliers" i18n>Manufacturers</a>
        <a routerLink="/rfq/new" i18n>Request for Quotation</a>
        <a routerLink="/requests" i18n>My requests</a>
        <a routerLink="/about" i18n>About us</a>
        @if (session.user()?.role === 'supplier') {
          <a class="end" routerLink="/console" i18n>Seller Central</a>
        } @else if (session.user()?.role === 'admin') {
          <a class="end" routerLink="/console" i18n>Admin console</a>
        } @else {
          <a class="end" routerLink="/sign-in" [queryParams]="{ returnUrl: '/console' }" i18n
            >Sell on {{ brand }}</a
          >
        }
      </nav>
    </div>
  `,
})
export class SiteHeader {
  protected readonly brand = BRAND;
  protected readonly destinations = DESTINATIONS;
  protected readonly cart = inject(CartStore);
  protected readonly session = inject(SessionStore);
  protected readonly products = inject(ProductStore);
  private readonly router = inject(Router);
  private readonly nav = inject(NavController);
  private timer?: ReturnType<typeof setTimeout>;

  private onCatalog(): boolean {
    return /^\/catalog(\?|$)/.test(this.router.url);
  }

  /** On the results page the list follows the typing. */
  protected typed(q: string): void {
    clearTimeout(this.timer);
    if (this.onCatalog()) this.timer = setTimeout(() => this.products.setFilters({ q }), 200);
  }

  protected search(event: Event, q: string): void {
    event.preventDefault();
    clearTimeout(this.timer);
    this.products.setFilters(this.onCatalog() ? { q } : { ...NO_FILTERS, q });
    if (!this.onCatalog()) void this.nav.navigateForward('/catalog');
  }

  protected browseAll(): void {
    this.products.setFilters(NO_FILTERS);
  }
}
