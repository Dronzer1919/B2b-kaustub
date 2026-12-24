import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonRouterLink,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { ProductStore, Category } from '../../core/data/product.store';
import { RecentStore } from '../../core/data/recent.store';

@Component({
  selector: 'app-home',
  imports: [
    CurrencyPipe,
    RouterLink,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
      IonRouterLink,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar><ion-title i18n>Home</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="app-column">
        <h2 class="ion-padding-horizontal" i18n>Shortcuts</h2>
        <ion-list>
          <ion-item button routerLink="/catalog" (click)="browse(null)">
            <ion-label i18n>Browse all products</ion-label>
          </ion-item>
          <ion-item button routerLink="/catalog" (click)="browse('electronics')">
            <ion-label i18n>Electronics</ion-label>
          </ion-item>
          <ion-item button routerLink="/catalog" (click)="browse('grocery')">
            <ion-label i18n>Grocery</ion-label>
          </ion-item>
          <ion-item button routerLink="/item/new">
            <ion-label i18n>Add a product</ion-label>
          </ion-item>
        </ion-list>
        <h2 class="ion-padding-horizontal" i18n>Recently viewed</h2>
        @if (recent.items().length) {
          <ion-list>
            @for (item of recent.items(); track item.id) {
              <ion-item button [routerLink]="['/catalog', item.id]">
                <ion-label>
                  <h3>{{ item.name }}</h3>
                  <p>{{ item.price | currency: item.currency }}</p>
                </ion-label>
              </ion-item>
            }
          </ion-list>
        } @else {
          <p class="ion-padding-horizontal" i18n>Products you open appear here.</p>
        }
      </div>
    </ion-content>
  `,
})
export class HomePage {
  protected readonly recent = inject(RecentStore);
  private readonly products = inject(ProductStore);

  constructor() {
    void this.recent.load();
  }

  protected browse(category: Category | null): void {
    this.products.setFilters({ category, q: '' });
  }
}
