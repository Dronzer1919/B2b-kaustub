import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonRouterLink,
  IonTextarea,
  IonTitle,
  IonToolbar,
  NavController,
  ViewWillEnter,
} from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { Rfq, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { Notifier } from '../../shared/ui/notifier.service';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-requests',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    StateView,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonRouterLink,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/account" /></ion-buttons>
        <ion-title i18n>Quote requests</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-column ion-padding">
        @if (!session.user()) {
          <div class="empty">
            <p i18n>Sign in to see your quote requests.</p>
            <ion-button routerLink="/sign-in" [queryParams]="{ returnUrl: '/requests' }" i18n>
              Sign in
            </ion-button>
          </div>
        } @else if (failure()) {
          <app-state-view state="error" [message]="failure()" (retry)="load()" />
        } @else if (!rfqs()) {
          <app-state-view state="loading" />
        } @else {
          @for (r of rfqs(); track r.id) {
            <article class="card rise">
              <div class="row spread">
                <strong>{{ r.productName }}</strong>
                <span class="pill" [class.good]="r.status !== 'open'">{{ labels[r.status] }}</span>
              </div>
              <p class="muted">
                {{ r.quantity }} {{ r.unit }} → {{ r.destination }} ·
                {{ r.createdAt | date: 'medium' }}
                @if (r.targetDate) {
                  · <span i18n>Needed by {{ r.targetDate | date }}</span>
                }
              </p>
              <p>{{ supplier() ? r.buyerName : r.supplierName }}</p>
              @if (r.message) {
                <p>“{{ r.message }}”</p>
              }
              @if (r.quote; as q) {
                <p>
                  <span class="price">{{ q.unitPrice | currency: q.currency }}</span>
                  <span i18n> per {{ r.unit }} · {{ q.leadTimeDays }} days lead time</span>
                </p>
                <p class="muted">{{ q.terms }}</p>
                <p class="muted" i18n>Valid until {{ q.validUntil | date }}</p>
              }
              @if (supplier() && r.status !== 'accepted') {
                <div class="fields">
                  <ion-input
                    #price
                    type="number"
                    fill="outline"
                    label="Unit price"
                    i18n-label
                    labelPlacement="stacked"
                  />
                  <ion-input
                    #days
                    type="number"
                    fill="outline"
                    label="Lead time (days)"
                    i18n-label
                    labelPlacement="stacked"
                  />
                </div>
                <ion-textarea
                  #terms
                  fill="outline"
                  label="Terms"
                  i18n-label
                  labelPlacement="stacked"
                />
                <ion-button (click)="quote(r, price.value, days.value, terms.value)" i18n>
                  Send quote
                </ion-button>
              } @else if (!supplier() && r.status === 'quoted') {
                <ion-button (click)="accept(r)" [disabled]="busy()" i18n
                  >Accept and order</ion-button
                >
              }
            </article>
          } @empty {
            <div class="empty">
              <p i18n>No quote requests yet. Open a product and choose “Request a quote”.</p>
              <ion-button routerLink="/catalog" i18n>Browse products</ion-button>
            </div>
          }
        }
      </div>
    </ion-content>
  `,
})
export class RequestsPage implements ViewWillEnter {
  protected readonly session = inject(SessionStore);
  private readonly trade = inject(TradeStore);
  private readonly notifier = inject(Notifier);
  private readonly nav = inject(NavController);

  protected readonly rfqs = signal<Rfq[] | null>(null);
  protected readonly failure = signal('');
  protected readonly busy = signal(false);
  protected readonly labels: Record<Rfq['status'], string> = {
    open: $localize`Waiting for quote`,
    quoted: $localize`Quoted`,
    accepted: $localize`Accepted`,
  };

  protected supplier(): boolean {
    return this.session.user()?.role === 'supplier';
  }

  ionViewWillEnter(): void {
    this.rfqs.set(null);
    if (this.session.user()) void this.load();
  }

  protected async load(): Promise<void> {
    this.failure.set('');
    try {
      this.rfqs.set(await this.trade.rfqs());
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  protected async quote(rfq: Rfq, price: unknown, days: unknown, terms: unknown): Promise<void> {
    try {
      await this.trade.sendQuote(rfq.id, {
        unitPrice: Number(price),
        leadTimeDays: days === '' || days == null ? NaN : Number(days),
        terms: String(terms ?? ''),
      });
      await this.notifier.show($localize`Quote sent.`);
      await this.load();
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected async accept(rfq: Rfq): Promise<void> {
    this.busy.set(true);
    try {
      await this.trade.acceptQuote(rfq.id);
      await this.notifier.show($localize`Quote accepted. Order placed.`);
      await this.nav.navigateForward('/orders');
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
