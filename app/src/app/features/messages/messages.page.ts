import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref, ViewWillEnter } from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { Conversation, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { Notifier } from '../../shared/ui/notifier.service';
import { StateView } from '../../shared/ui/state-view';

/** Chat of a manufacturer with a buyer or an administrator. ?supplier= and ?product= open one. */
@Component({
  selector: 'app-messages',
  imports: [
    DatePipe,
    RouterLink,
    SiteHeader,
    StateView,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
  ],
  styles: `
    .layout {
      display: grid;
      gap: var(--app-space-3);
      align-items: start;
    }
    @media (min-width: 800px) {
      .layout {
        grid-template-columns: 280px minmax(0, 1fr);
      }
    }
    .list button {
      display: grid;
      width: 100%;
      padding: 10px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .list button[aria-current='true'] {
      background: var(--app-accent-soft);
    }
    .bubble {
      max-width: 80%;
      width: fit-content;
      padding: 8px 12px;
      margin: 6px 0;
      border-radius: 12px;
      background: var(--ion-background-color);
    }
    .bubble.own {
      margin-left: auto;
      background: var(--app-accent-soft);
    }
    .bubble small {
      display: block;
      color: var(--app-muted);
    }
    form {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="app-wide">
        <h1 class="page-title" i18n>Messages</h1>
        @if (!session.user()) {
          <div class="panel">
            <p i18n>Sign in to read and send messages.</p>
            <a class="btn" routerLink="/sign-in" [queryParams]="{ returnUrl: '/messages' }" i18n
              >Sign in</a
            >
          </div>
        } @else if (!all()) {
          <app-state-view state="loading" />
        } @else {
          <div class="layout">
            <nav class="panel list" aria-label="Conversations" i18n-aria-label>
              @for (c of all(); track c.id) {
                <button
                  type="button"
                  [attr.aria-current]="current()?.id === c.id"
                  (click)="selected.set(c.id)"
                >
                  <strong>{{ role() === 'buyer' ? c.supplierName : c.buyerName }}</strong>
                  <span class="muted">{{ c.productName }}</span>
                </button>
              } @empty {
                @if (role() === 'buyer') {
                  <p class="muted" i18n>
                    No conversations yet. Open a product and choose Chat now.
                  </p>
                } @else if (role() === 'admin') {
                  <p class="muted" i18n>No conversations yet. Choose Message on a manufacturer.</p>
                } @else {
                  <p class="muted" i18n>No conversations yet.</p>
                }
              }
            </nav>
            @if (current() || isNew()) {
              <section class="panel">
                @if (current(); as c) {
                  @if (c.productId) {
                    <a [routerLink]="['/catalog', c.productId]">{{ c.productName }}</a>
                  }
                  @for (m of c.messages; track $index) {
                    <div class="bubble" [class.own]="m.from === role()">
                      {{ m.text }}
                      <small>{{ m.at | date: 'short' }}</small>
                    </div>
                  }
                } @else {
                  <p class="muted" i18n>Start a conversation with this manufacturer.</p>
                }
                <form (submit)="$event.preventDefault(); send(box)">
                  <input
                    #box
                    class="input"
                    maxlength="500"
                    placeholder="Write a message"
                    i18n-placeholder
                    aria-label="Message"
                    i18n-aria-label
                  />
                  <button type="submit" class="btn" i18n>Send</button>
                </form>
              </section>
            }
          </div>
        }
      </main>
    </ion-content>
  `,
})
export class MessagesPage implements ViewWillEnter {
  readonly supplier = input<string>();
  readonly product = input<string>();

  protected readonly session = inject(SessionStore);
  private readonly trade = inject(TradeStore);
  private readonly notifier = inject(Notifier);

  protected readonly all = signal<Conversation[] | null>(null);
  protected readonly selected = signal<string | null>(null);
  protected readonly role = computed(() => this.session.user()?.role);
  protected readonly isNew = computed(
    () => !!this.supplier() && !this.all()?.some((c) => c.supplierId === this.supplier()),
  );
  protected readonly current = computed(() => {
    const all = this.all() ?? [];
    if (this.selected()) return all.find((c) => c.id === this.selected());
    return this.supplier() ? all.find((c) => c.supplierId === this.supplier()) : all[0];
  });

  async ionViewWillEnter(): Promise<void> {
    this.selected.set(null);
    this.all.set(null);
    if (!this.session.user()) return;
    try {
      this.all.set(await this.trade.conversations());
    } catch (error) {
      this.all.set([]);
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected async send(box: HTMLInputElement): Promise<void> {
    const text = box.value.trim();
    if (!text) return;
    const current = this.current();
    try {
      const updated = await this.trade.send({
        text,
        conversationId: current?.id,
        supplierId: current?.supplierId ?? this.supplier(),
        productId: this.product(),
      });
      box.value = '';
      this.all.update((all) => [updated, ...(all ?? []).filter((c) => c.id !== updated.id)]);
      this.selected.set(updated.id);
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }
}
