import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  InfiniteScrollCustomEvent,
  IonContent,
  IonHeader,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRouterLinkWithHref,
  ViewWillEnter,
} from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { Pager } from '../../core/data/pager';
import { Supplier, SupplierQuery, TradeStore } from '../../core/data/trade.store';
import { SiteHeader } from '../../layout/site-header';
import { photo } from '../../shared/brand';
import { SiteFooter } from '../../shared/ui/site-footer';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-suppliers',
  imports: [
    RouterLink,
    StateView,
    IonContent,
    IonHeader,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonRouterLinkWithHref,
    SiteHeader,
    SiteFooter,
  ],
  styles: `
    .maker {
      display: grid;
      gap: var(--app-space-4);
    }
    @media (min-width: 800px) {
      .maker {
        grid-template-columns: minmax(0, 1fr) 320px;
      }
    }
    h2 {
      margin: 0;
      font-size: 1.1rem;
      font-weight: 800;
    }
    h2 a {
      color: inherit;
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: var(--app-space-5);
      font-size: 0.85rem;
    }
    dd {
      margin: 0;
      font-size: 1rem;
      font-weight: 800;
    }
    .cover {
      width: 100%;
      height: 180px;
      border-radius: 8px;
      object-fit: cover;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-wide">
        <h1 class="page-title" i18n>Manufacturers</h1>
        <div class="row">
          <input
            #box
            type="search"
            class="input"
            style="max-width: 360px"
            placeholder="Name, country or capability"
            i18n-placeholder
            aria-label="Search suppliers"
            i18n-aria-label
            (input)="search(box.value)"
          />
          <button
            type="button"
            class="chip"
            [attr.aria-pressed]="verifiedOnly()"
            (click)="toggleVerified()"
            i18n
          >
            Verified only
          </button>
          @if (isAdmin()) {
            <a class="btn small" routerLink="/console" [queryParams]="{ tab: 'add' }" i18n
              >Add manufacturer</a
            >
          } @else if (!isSignedIn()) {
            <a class="btn small" routerLink="/manufacturer/register" i18n
              >Register as a manufacturer</a
            >
          }
        </div>
        @if (list.failure() && !list.items()) {
          <app-state-view state="error" [message]="list.failure()" (retry)="list.refresh()" />
        } @else if (!list.items()) {
          <app-state-view state="loading" />
        } @else if (!list.items()!.length) {
          <app-state-view state="empty" message="No suppliers match." i18n-message />
        } @else {
          @for (s of list.items(); track s.id) {
            <article class="panel maker ion-margin-top">
              <div>
                <h2>
                  <a [routerLink]="['/suppliers', s.id]">{{ s.name }}</a>
                </h2>
                <p class="muted" i18n>
                  {{ s.businessType }} · {{ s.years }} yrs · {{ s.city }}, {{ s.country }} ·
                  {{ s.productCount }} offers
                </p>
                @if (s.verified) {
                  <span class="pill good" i18n>Verified</span>
                }
                <dl>
                  <div>
                    <dt i18n>Rating</dt>
                    <dd>
                      @if (s.reviews) {
                        <span class="stars">★ {{ s.rating }}</span> ({{ s.reviews }})
                      } @else {
                        <span i18n>No reviews yet</span>
                      }
                    </dd>
                  </div>
                  <div>
                    <dt i18n>On-time delivery</dt>
                    <dd>{{ s.onTimePercent ? s.onTimePercent + '%' : '—' }}</dd>
                  </div>
                  <div>
                    <dt i18n>Response time</dt>
                    <dd i18n>≤ {{ s.responseHours }} h</dd>
                  </div>
                  <div>
                    <dt i18n>Floor space</dt>
                    <dd i18n>{{ s.factorySize }} m²</dd>
                  </div>
                </dl>
                <p class="row">
                  @for (c of s.capabilities; track c) {
                    <span class="pill">{{ c }}</span>
                  }
                </p>
                <a class="btn small" routerLink="/messages" [queryParams]="{ supplier: s.id }" i18n
                  >Contact supplier</a
                >
              </div>
              <img class="cover" [src]="photo(s.cover)" alt="" loading="lazy" />
            </article>
          }
          @if (list.failure()) {
            <p role="alert">
              {{ list.failure() }}
              <button type="button" class="btn ghost small" (click)="list.loadMore()" i18n>
                Retry
              </button>
            </p>
          }
          <p class="muted" i18n>Company figures and ratings shown here are sample data.</p>
        }
        <ion-infinite-scroll [disabled]="!list.hasMore()" (ionInfinite)="more($event)">
          <ion-infinite-scroll-content />
        </ion-infinite-scroll>
      </main>
      <!-- The footer would keep the end of the list out of reach of the infinite scroll. -->
      @if (!list.hasMore()) {
        <app-site-footer />
      }
    </ion-content>
  `,
})
export class SuppliersPage implements ViewWillEnter {
  private readonly session = inject(SessionStore);
  private timer?: ReturnType<typeof setTimeout>;
  private query = '';
  private readonly trade = inject(TradeStore);

  protected readonly list = new Pager<Supplier, Pick<SupplierQuery, 'q' | 'verified'>>(
    (query) => this.trade.suppliers(query),
    10,
  );
  protected readonly photo = photo;
  protected readonly verifiedOnly = signal(false);
  protected readonly isSignedIn = computed(() => !!this.session.user());
  protected readonly isAdmin = computed(() => this.session.user()?.role === 'admin');

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  ionViewWillEnter(): void {
    void this.list.refresh();
  }

  protected search(query: string): void {
    this.query = query.trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.apply(), 300);
  }

  protected toggleVerified(): void {
    this.verifiedOnly.set(!this.verifiedOnly());
    clearTimeout(this.timer);
    this.apply();
  }

  protected async more(event: InfiniteScrollCustomEvent): Promise<void> {
    await this.list.loadMore();
    await event.target.complete();
  }

  private apply(): void {
    void this.list.setFilters({
      q: this.query || undefined,
      verified: this.verifiedOnly() || undefined,
    });
  }
}
