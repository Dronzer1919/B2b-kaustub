import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonRouterLink,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { Order, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-orders',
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
    IonRouterLink,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/account" /></ion-buttons>
        <ion-title i18n>Orders</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-column ion-padding">
        @if (!session.user()) {
          <div class="empty">
            <p i18n>Sign in to see your orders.</p>
            <ion-button routerLink="/sign-in" [queryParams]="{ returnUrl: '/orders' }" i18n>
              Sign in
            </ion-button>
          </div>
        } @else if (failure()) {
          <app-state-view state="error" [message]="failure()" (retry)="load()" />
        } @else if (!orders()) {
          <app-state-view state="loading" />
        } @else {
          @for (o of orders(); track o.id) {
            <article class="card rise">
              <div class="row spread">
                <strong i18n>Order {{ o.id }}</strong>
                <span class="pill good" i18n>Placed</span>
              </div>
              <p class="muted">{{ o.createdAt | date: 'medium' }} · {{ o.destination }}</p>
              @for (line of o.lines; track line.productId) {
                <p class="row spread">
                  <span
                    >{{ line.quantity }} {{ line.unit }} × {{ line.name }} ·
                    {{ line.supplierName }}</span
                  >
                  <span>{{ line.unitPrice * line.quantity | currency: o.currency }}</span>
                </p>
              }
              <p class="row spread">
                <span i18n>Goods total</span>
                <strong class="price">{{ o.total | currency: o.currency }}</strong>
              </p>
            </article>
          } @empty {
            <div class="empty">
              <p i18n>No orders yet.</p>
              <ion-button routerLink="/catalog" i18n>Browse products</ion-button>
            </div>
          }
        }
      </div>
    </ion-content>
  `,
})
export class OrdersPage implements ViewWillEnter {
  protected readonly session = inject(SessionStore);
  private readonly trade = inject(TradeStore);
  protected readonly orders = signal<Order[] | null>(null);
  protected readonly failure = signal('');

  ionViewWillEnter(): void {
    this.orders.set(null);
    if (this.session.user()) void this.load();
  }

  protected async load(): Promise<void> {
    this.failure.set('');
    try {
      this.orders.set(await this.trade.orders());
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }
}
