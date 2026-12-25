import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref, ViewWillEnter } from '@ionic/angular';
import { Supplier, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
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
            (input)="query.set(box.value)"
          />
          <button
            type="button"
            class="chip"
            [attr.aria-pressed]="verifiedOnly()"
            (click)="verifiedOnly.set(!verifiedOnly())"
            i18n
          >
            Verified only
          </button>
        </div>
        @if (failure()) {
          <app-state-view state="error" [message]="failure()" (retry)="load()" />
        } @else if (!all()) {
          <app-state-view state="loading" />
        } @else if (!shown().length) {
          <app-state-view state="empty" message="No suppliers match." i18n-message />
        } @else {
          @for (s of shown(); track s.id) {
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
                      <span class="stars">★ {{ s.rating }}</span> ({{ s.reviews }})
                    </dd>
                  </div>
                  <div>
                    <dt i18n>On-time delivery</dt>
                    <dd>{{ s.onTimePercent }}%</dd>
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
          <p class="muted" i18n>Company figures and ratings shown here are sample data.</p>
        }
      </main>
      <app-site-footer />
    </ion-content>
  `,
})
export class SuppliersPage implements ViewWillEnter {
  private readonly trade = inject(TradeStore);

  protected readonly all = signal<Supplier[] | null>(null);
  protected readonly failure = signal('');
  protected readonly photo = photo;
  protected readonly query = signal('');
  protected readonly verifiedOnly = signal(false);
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return (this.all() ?? []).filter(
      (s) =>
        (!this.verifiedOnly() || s.verified) &&
        [s.name, s.country, ...s.capabilities].join(' ').toLowerCase().includes(q),
    );
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failure.set('');
    try {
      this.all.set(await this.trade.suppliers());
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }
}
