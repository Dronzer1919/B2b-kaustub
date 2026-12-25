import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonRouterLinkWithHref,
  IonSearchbar,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { Supplier, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-suppliers',
  imports: [
    RouterLink,
    StateView,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
    IonSearchbar,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar><ion-title i18n>Suppliers</ion-title></ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          placeholder="Name, country or capability"
          i18n-placeholder
          aria-label="Search suppliers"
          i18n-aria-label
          (ionInput)="query.set($any($event).detail.value ?? '')"
        />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-wide">
        <div class="row">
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
          <div class="grid ion-margin-top">
            @for (s of shown(); track s.id) {
              <a class="card lift rise" [routerLink]="['/suppliers', s.id]">
                <div class="row spread">
                  <strong>{{ s.name }}</strong>
                  @if (s.verified) {
                    <span class="pill good" i18n>Verified</span>
                  }
                </div>
                <p class="muted">
                  {{ s.country }} · <span i18n>{{ s.years }} years</span>
                </p>
                <p>
                  <span class="stars">★ {{ s.rating }}</span> ({{ s.reviews }})
                </p>
                <p class="row">
                  @for (c of s.capabilities; track c) {
                    <span class="pill">{{ c }}</span>
                  }
                </p>
                <p class="muted" i18n>{{ s.productCount }} offers</p>
              </a>
            }
          </div>
          <p class="muted" i18n>Ratings and reviews shown here are sample data.</p>
        }
      </div>
    </ion-content>
  `,
})
export class SuppliersPage implements ViewWillEnter {
  private readonly trade = inject(TradeStore);

  protected readonly all = signal<Supplier[] | null>(null);
  protected readonly failure = signal('');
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
