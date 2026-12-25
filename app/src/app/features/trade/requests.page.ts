import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonRouterLinkWithHref,
  NavController,
  ViewWillEnter,
} from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { Quote, Rfq, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { Notifier } from '../../shared/ui/notifier.service';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-requests',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    SiteHeader,
    StateView,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
  ],
  styles: `
    .quote {
      padding: 10px 0;
      border-top: 1px solid var(--app-border);
    }
    form {
      display: grid;
      gap: 8px;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-column ion-padding">
        <div class="row spread">
          <h1 class="page-title" i18n>Quote requests</h1>
          @if (!supplier()) {
            <a class="btn small" routerLink="/rfq/new" i18n>New request</a>
          }
        </div>
        @if (!session.user()) {
          <div class="panel">
            <p i18n>Sign in to see your quote requests.</p>
            <a class="btn" routerLink="/sign-in" [queryParams]="{ returnUrl: '/requests' }" i18n
              >Sign in</a
            >
          </div>
        } @else if (failure()) {
          <app-state-view state="error" [message]="failure()" (retry)="load()" />
        } @else if (!rfqs()) {
          <app-state-view state="loading" />
        } @else {
          @for (r of rfqs(); track r.id) {
            <article class="panel" [attr.data-rfq]="r.id">
              <div class="row spread">
                <strong>{{ r.productName }}</strong>
                <span class="pill" [class.good]="r.status !== 'open'">{{ labels[r.status] }}</span>
              </div>
              <p class="muted">
                {{ r.quantity }} {{ r.unit }} → {{ r.destination }} ·
                {{ r.createdAt | date: 'medium' }}
                @if (r.targetPrice) {
                  · <span i18n>Target {{ r.targetPrice | currency: 'USD' }}</span>
                }
                @if (r.targetDate) {
                  · <span i18n>Needed by {{ r.targetDate | date }}</span>
                }
                @if (supplier()) {
                  · {{ r.buyerName }}
                }
              </p>
              @if (r.message) {
                <p>“{{ r.message }}”</p>
              }
              @for (q of r.quotes; track q.id) {
                <div class="quote">
                  <div class="row spread">
                    <a [routerLink]="['/suppliers', q.supplierId]">{{ q.supplierName }}</a>
                    <span>
                      <strong class="price">{{ q.unitPrice | currency: q.currency }}</strong>
                      / {{ r.unit }}
                    </span>
                  </div>
                  <p class="muted" i18n>
                    Total {{ q.unitPrice * r.quantity | currency: q.currency }} ·
                    {{ q.leadTimeDays }} days lead time · valid until {{ q.validUntil | date }}
                  </p>
                  <p class="muted">{{ q.terms }}</p>
                  @if (!supplier() && r.status === 'quoted') {
                    <button
                      type="button"
                      class="btn small"
                      [disabled]="busy()"
                      (click)="accept(r, q)"
                      i18n
                    >
                      Accept and order
                    </button>
                  }
                </div>
              } @empty {
                <p class="muted" i18n>No quotes yet.</p>
              }
              @if (supplier() && r.status !== 'accepted') {
                <form
                  (submit)="$event.preventDefault(); quote(r, price.value, days.value, terms.value)"
                >
                  <div class="fields">
                    <label class="field">
                      <span i18n>Unit price (USD)</span>
                      <input #price type="number" step="0.01" />
                    </label>
                    <label class="field">
                      <span i18n>Lead time (days)</span>
                      <input #days type="number" />
                    </label>
                  </div>
                  <label class="field">
                    <span i18n>Terms</span>
                    <textarea #terms rows="2" maxlength="300"></textarea>
                  </label>
                  <button type="submit" class="btn small" i18n>Send quote</button>
                </form>
              }
            </article>
          } @empty {
            <div class="panel">
              <p i18n>No quote requests yet.</p>
              <a class="btn" routerLink="/rfq/new" i18n>Post a request</a>
            </div>
          }
        }
      </main>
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
  protected readonly supplier = computed(() => this.session.user()?.role === 'supplier');
  protected readonly labels: Record<Rfq['status'], string> = {
    open: $localize`Waiting for quote`,
    quoted: $localize`Quoted`,
    accepted: $localize`Accepted`,
  };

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

  protected async quote(rfq: Rfq, price: string, days: string, terms: string): Promise<void> {
    try {
      await this.trade.sendQuote(rfq.id, {
        unitPrice: Number(price),
        leadTimeDays: days === '' ? NaN : Number(days),
        terms,
      });
      await this.notifier.show($localize`Quote sent.`);
      await this.load();
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected async accept(rfq: Rfq, quote: Quote): Promise<void> {
    this.busy.set(true);
    try {
      await this.trade.acceptQuote(rfq.id, quote.id);
      await this.notifier.show($localize`Quote accepted. Pay to start production.`);
      await this.nav.navigateForward('/orders');
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
