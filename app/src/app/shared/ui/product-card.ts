import { CurrencyPipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonRouterLinkWithHref } from '@ionic/angular';
import { imageFor } from '../../shared/brand';

/** A product summary from the API fits the card. */
export interface CardProduct {
  id: string;
  name: string;
  headline?: string;
  category: string;
  art?: string;
  supplierName: string;
  supplierCountry: string;
  price: number;
  currency: string;
  moq: number;
  unit: string;
  verified?: boolean;
  minPrice?: number;
  unitsSold?: number;
  reviews?: number;
  rating?: number;
  supplierYears?: number;
  supplierId?: string;
}

@Component({
  selector: 'app-product-card',
  imports: [CurrencyPipe, RouterLink, IonButton, IonRouterLinkWithHref],
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    article.card {
      display: flex;
      height: 100%;
      flex-direction: column;
      margin: 0;
      padding: 0;
      overflow: hidden;
    }
    .media {
      display: block;
      background: var(--app-accent-soft);
    }
    img {
      display: block;
      width: 100%;
      height: 170px;
      object-fit: cover;
    }
    .body {
      flex: 1;
      padding: var(--app-space-3) var(--app-space-4) var(--app-space-4);
    }
    h3 {
      margin: 0 0 4px;
      font-size: 1rem;
      font-weight: 700;
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    h3 a {
      color: inherit;
      text-decoration: none;
    }
    p {
      margin: 4px 0;
      font-size: 0.85rem;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--app-space-2);
      padding: 0 var(--app-space-3) var(--app-space-3);
    }
    ion-button {
      min-width: 0;
      margin: 0;
      font-size: 0.8rem;
    }
  `,
  template: `
    @let p = product();
    <article class="card lift rise">
      <a
        class="media"
        [routerLink]="['/catalog', p.id]"
        aria-label="View product: {{ p.headline ?? p.name }}"
        i18n-aria-label
      >
        <img [src]="image(p)" [alt]="p.headline ?? p.name" width="400" height="300" loading="lazy" />
      </a>
      <div class="body">
        <h3><a [routerLink]="['/catalog', p.id]">{{ p.headline ?? p.name }}</a></h3>
        <p class="price">
          @if (p.minPrice && p.minPrice < p.price) {
            {{ p.minPrice | currency: p.currency }} –
          }
          {{ p.price | currency: p.currency }}
        </p>
        <p class="muted">
          @if (p.rating) {
            <span class="stars">★ {{ p.rating }}</span> ({{ p.reviews }}) ·
          }
          <span i18n>{{ p.unitsSold ?? 0 }} sold</span>
        </p>
        <p class="muted">
          {{ p.supplierName }} · {{ p.supplierCountry }}
          @if (p.supplierYears) {
            · <span i18n>{{ p.supplierYears }} yrs</span>
          }
        </p>
        <p class="row spread">
          <span class="muted" i18n>MOQ {{ p.moq }} {{ p.unit }}</span>
          @if (p.verified) {
            <span class="pill good" i18n>Verified</span>
          }
        </p>
      </div>
      @if (showCart()) {
        <div class="actions">
          <ion-button fill="outline" [routerLink]="['/catalog', p.id]" i18n>Details & quote</ion-button>
          <ion-button [disabled]="adding()" (click)="addToCart.emit(p)" i18n>Add to cart</ion-button>
        </div>
      }
    </article>
  `,
})
export class ProductCard {
  readonly product = input.required<CardProduct>();
  readonly showCart = input(false);
  readonly adding = input(false);
  readonly addToCart = output<CardProduct>();
  protected readonly image = imageFor;
}
