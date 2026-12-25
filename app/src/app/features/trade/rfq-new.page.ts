import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref, NavController } from '@ionic/angular';
import { CartStore } from '../../core/data/cart.store';
import { SessionStore } from '../../core/data/session.store';
import { RfqInput, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { DESTINATIONS } from '../../shared/brand';

@Component({
  selector: 'app-rfq-new',
  imports: [RouterLink, SiteHeader, IonContent, IonHeader, IonRouterLinkWithHref],
  styles: `
    form {
      display: grid;
      gap: var(--app-space-3);
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-column ion-padding">
        <h1 class="page-title" i18n>Request for Quotation</h1>
        <p class="muted" i18n>Describe what you need. Every matching supplier can answer.</p>
        @if (!session.user()) {
          <div class="panel">
            <p i18n>Sign in with a buyer account to post a request.</p>
            <a class="btn" routerLink="/sign-in" [queryParams]="{ returnUrl: '/rfq/new' }" i18n
              >Sign in</a
            >
          </div>
        } @else {
          <form #form class="panel" (submit)="$event.preventDefault(); submit(form)">
            <label class="field">
              <span i18n>Product you are looking for</span>
              <input name="title" maxlength="100" required />
            </label>
            <label class="field">
              <span i18n>Category</span>
              <select name="category">
                <option value="electronics" i18n>Electronics</option>
                <option value="grocery" i18n>Grocery</option>
              </select>
            </label>
            <div class="fields">
              <label class="field">
                <span i18n>Quantity</span>
                <input name="quantity" type="number" min="1" required />
              </label>
              <label class="field">
                <span i18n>Unit</span>
                <input name="unit" value="piece" maxlength="20" />
              </label>
              <label class="field">
                <span i18n>Target unit price (USD, optional)</span>
                <input name="targetPrice" type="number" min="0" step="0.01" />
              </label>
              <label class="field">
                <span i18n>Deliver to</span>
                <select name="destination">
                  @for (d of destinations; track d) {
                    <option [value]="d" [selected]="d === cart.destination()">{{ d }}</option>
                  }
                </select>
              </label>
              <label class="field">
                <span i18n>Needed by (optional)</span>
                <input name="targetDate" type="date" />
              </label>
            </div>
            <label class="field">
              <span i18n>Specifications</span>
              <textarea name="message" rows="4" maxlength="500"></textarea>
            </label>
            @if (failure()) {
              <p role="alert">{{ failure() }}</p>
            }
            <button type="submit" class="btn" [disabled]="busy()" i18n>Post request</button>
          </form>
        }
      </main>
    </ion-content>
  `,
})
export class RfqNewPage {
  protected readonly session = inject(SessionStore);
  protected readonly cart = inject(CartStore);
  private readonly trade = inject(TradeStore);
  private readonly nav = inject(NavController);
  protected readonly destinations = DESTINATIONS;
  protected readonly failure = signal('');
  protected readonly busy = signal(false);

  protected async submit(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    this.busy.set(true);
    this.failure.set('');
    try {
      await this.trade.requestQuote({
        title: value('title'),
        category: value('category') as RfqInput['category'],
        unit: value('unit'),
        quantity: Number(value('quantity')),
        targetPrice: Number(value('targetPrice')) || undefined,
        destination: value('destination'),
        targetDate: value('targetDate') || null,
        message: value('message'),
      });
      form.reset();
      await this.nav.navigateForward('/requests');
    } catch (error) {
      this.failure.set(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
