import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonRouterLinkWithHref } from '@ionic/angular';
import { BRAND } from '../brand';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, IonRouterLinkWithHref],
  styles: `
    :host {
      display: block;
      margin-top: var(--app-space-5);
      border-top: 1px solid var(--app-border);
      background: var(--app-surface);
      font-size: 0.85rem;
    }
    .columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: var(--app-space-4);
      max-width: var(--app-wide-width);
      margin: 0 auto;
      padding: var(--app-space-5) var(--app-space-4);
    }
    h2 {
      margin: 0 0 8px;
      font-size: 0.9rem;
      font-weight: 800;
    }
    a {
      display: block;
      padding: 3px 0;
      color: var(--app-muted);
      text-decoration: none;
    }
    p {
      margin: 0;
      padding: 0 var(--app-space-4) var(--app-space-4);
      color: var(--app-muted);
      text-align: center;
    }
  `,
  template: `
    <footer>
      <div class="columns">
        <div>
          <h2 i18n>Source</h2>
          <a routerLink="/catalog" i18n>All products</a>
          <a routerLink="/suppliers" i18n>Manufacturers</a>
          <a routerLink="/rfq/new" i18n>Request for Quotation</a>
        </div>
        <div>
          <h2 i18n>Buying</h2>
          <a routerLink="/cart" i18n>Cart</a>
          <a routerLink="/orders" i18n>Track orders</a>
          <a routerLink="/requests" i18n>Quote requests</a>
          <a routerLink="/messages" i18n>Messages</a>
        </div>
        <div>
          <h2 i18n>Selling</h2>
          <a routerLink="/console" i18n>Seller Central</a>
          <a routerLink="/item/new" i18n>List a product</a>
        </div>
        <div>
          <h2 i18n>Account</h2>
          <a routerLink="/about" i18n>About us</a>
          <a routerLink="/register" i18n>Create account</a>
          <a routerLink="/sign-in" i18n>Sign in</a>
          <a href="img/credits.html" target="_blank" rel="noopener" i18n>Photo credits</a>
        </div>
      </div>
      <p i18n>
        {{ brand }} is a demonstration. Companies, prices, ratings and orders are sample data.
      </p>
    </footer>
  `,
})
export class SiteFooter {
  protected readonly brand = BRAND;
}
