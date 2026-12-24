import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonRouterLink,
  IonTitle,
  IonToolbar,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular';
import { Product, ProductStore } from '../../core/data/product.store';
import { RecentStore } from '../../core/data/recent.store';
import { SessionStore } from '../../core/data/session.store';
import { AppError, asAppError } from '../../core/http/app-error';
import { ShareService } from '../../core/platform/share.service';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-detail',
  imports: [
    CurrencyPipe,
    RouterLink,
    StateView,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonRouterLink,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    img {
      display: block;
      width: 100%;
      max-width: 320px;
      height: auto;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      margin: 0 auto;
    }
    h1,
    .description {
      padding: 0 var(--app-space-4);
    }
  `,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/catalog" />
        </ion-buttons>
        <ion-title i18n>Product</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="share()" [disabled]="!product()" i18n>Share</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-column">
        @if (product(); as p) {
          <img [src]="image()" [alt]="p.name" width="320" height="240" />
          <h1>{{ p.name }}</h1>
          <p class="description">{{ p.description }}</p>
          <ion-list>
            <ion-item>
              <ion-label i18n>Price</ion-label>
              <ion-label slot="end">{{ p.price | currency: p.currency }}</ion-label>
            </ion-item>
            <ion-item>
              <ion-label i18n>Minimum order</ion-label>
              <ion-label slot="end">{{ p.moq }} {{ p.unit }}</ion-label>
            </ion-item>
            <ion-item>
              <ion-label i18n>Lead time</ion-label>
              <ion-label slot="end" i18n>{p.leadTimeDays, plural, =1 {1 day} other {{{ p.leadTimeDays }} days}}</ion-label>
            </ion-item>
            <ion-item>
              <ion-label>
                <h2>{{ p.supplierName }}</h2>
                <p>{{ p.supplierCountry }}</p>
              </ion-label>
            </ion-item>
          </ion-list>
          @if (mine()) {
            <ion-button expand="block" [routerLink]="['/item', p.id, 'edit']" i18n>
              Edit product
            </ion-button>
          }
        } @else if (failure(); as error) {
          <app-state-view
            [state]="error.kind === 'offline' ? 'offline' : 'error'"
            [message]="error.message"
            (retry)="load()"
          />
        } @else {
          <app-state-view state="loading" />
        }
      </div>
    </ion-content>
  `,
})
export class DetailPage implements ViewWillEnter {
  readonly id = input.required<string>();

  private readonly products = inject(ProductStore);
  private readonly recent = inject(RecentStore);
  private readonly session = inject(SessionStore);
  private readonly shareService = inject(ShareService);
  private readonly toasts = inject(ToastController);

  protected readonly product = signal<Product | null>(null);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly image = computed(() => {
    const product = this.product();
    return product?.photo ?? `${product?.category}.svg`;
  });
  protected readonly mine = computed(() => {
    const user = this.session.user();
    return !!user && this.product()?.ownerId === user.id;
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    const id = this.id();
    this.failure.set(null);
    try {
      const product = await this.products.get(id);
      if (id !== this.id()) return;
      this.product.set(product);
      void this.recent.add(product);
    } catch (error) {
      this.failure.set(asAppError(error));
    }
  }

  protected async share(): Promise<void> {
    const product = this.product();
    if (!product) return;
    const outcome = await this.shareService.share(product.name, `/catalog/${product.id}`);
    if (outcome === 'shared') return;
    const toast = await this.toasts.create({
      message:
        outcome === 'copied' ? $localize`Link copied.` : $localize`The link was not shared.`,
      duration: 2000,
    });
    await toast.present();
  }
}
