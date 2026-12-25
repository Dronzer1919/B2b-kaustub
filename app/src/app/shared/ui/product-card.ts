import { CurrencyPipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonRouterLinkWithHref } from '@ionic/angular';
import { imageFor } from '../brand';

/** A product summary from the API fits the card. */
export interface CardProduct {
  id: string;
  name: string;
  headline?: string;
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
  discountPercent?: number;
}

@Component({
  selector: 'app-product-card',
  imports: [CurrencyPipe, RouterLink, IonRouterLinkWithHref],
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    article {
      display: flex;
      height: 100%;
      flex-direction: column;
      overflow: hidden;
      border-radius: var(--app-radius);
      background: var(--app-surface);
    }
    article:hover {
      box-shadow: var(--app-shadow-lift);
    }
    .media {
      position: relative;
      display: block;
    }
    img {
      display: block;
      width: 100%;
      height: 200px;
      object-fit: cover;
    }
    .off {
      position: absolute;
      top: 8px;
      left: 8px;
      padding: 2px 8px;
      border-radius: 6px;
      background: #b3261e;
      color: #fff;
      font-size: 0.75rem;
      font-weight: 700;
    }
    .body {
      flex: 1;
      padding: 8px 12px 10px;
    }
    h3 {
      display: -webkit-box;
      overflow: hidden;
      margin: 0;
      font-size: 0.92rem;
      font-weight: 500;
      line-height: 1.35;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    h3 a {
      color: inherit;
      text-decoration: none;
    }
    p {
      overflow: hidden;
      margin: 3px 0 0;
      font-size: 0.8rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .price {
      color: inherit;
      font-size: 1.1rem;
    }
    .actions {
      display: flex;
      gap: 6px;
      padding: 0 10px 12px;
    }
    .actions .btn {
      flex: 1;
      min-width: 0;
      padding: 0 6px;
    }
  `,
  template: `
    @let p = product();
    <article>
      <a
        class="media"
        [routerLink]="['/catalog', p.id]"
        aria-label="View product: {{ p.headline ?? p.name }}"
        i18n-aria-label
      >
        <img
          [src]="image(p)"
          [alt]="p.headline ?? p.name"
          width="400"
          height="400"
          loading="lazy"
        />
        @if (p.discountPercent) {
          <span class="off" i18n>{{ p.discountPercent }}% off sample</span>
        }
      </a>
      <div class="body">
        <h3>
          <a [routerLink]="['/catalog', p.id]">{{ p.headline ?? p.name }}</a>
        </h3>
        <p class="price">
          @if (p.minPrice && p.minPrice < p.price) {
            {{ p.minPrice | currency: p.currency }} -
          }
          {{ p.price | currency: p.currency }}
        </p>
        <p class="muted" i18n>Min. order: {{ p.moq }} {{ p.unit }} · {{ p.unitsSold ?? 0 }} sold</p>
        <p class="muted">
          @if (p.verified) {
            <strong class="stars" i18n>✔ Verified</strong> ·
          }
          @if (p.supplierYears) {
            <span i18n>{{ p.supplierYears }} yrs</span> ·
          }
          {{ p.supplierCountry }}
          @if (p.rating) {
            · ★ {{ p.rating }} ({{ p.reviews }})
          }
        </p>
        <p class="muted">{{ p.supplierName }}</p>
      </div>
      @if (showCart()) {
        <div class="actions">
          <a class="btn ghost small" [routerLink]="['/catalog', p.id]" i18n>Contact supplier</a>
          <button
            type="button"
            class="btn small"
            [disabled]="adding()"
            (click)="addToCart.emit(p)"
            i18n
          >
            Add to cart
          </button>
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
