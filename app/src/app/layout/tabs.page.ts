import { Component, inject } from '@angular/core';
import { IonBadge, IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { CartStore } from '../core/data/cart.store';

@Component({
  selector: 'app-tabs',
  imports: [IonBadge, IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs],
  styles: `
    @media (min-width: 992px) {
      ion-tab-bar {
        display: none;
      }
    }
  `,
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        @for (tab of tabs; track tab.id) {
          <ion-tab-button [tab]="tab.id" [href]="'/' + tab.id">
            <ion-icon [name]="tab.icon" aria-hidden="true" />
            <ion-label>{{ tab.label }}</ion-label>
            @if (tab.id === 'cart' && cart.count()) {
              <ion-badge>{{ cart.count() }}</ion-badge>
            }
          </ion-tab-button>
        }
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {
  protected readonly cart = inject(CartStore);
  protected readonly tabs = [
    { id: 'home', icon: 'home-outline', label: $localize`Home` },
    { id: 'catalog', icon: 'grid-outline', label: $localize`Products` },
    { id: 'messages', icon: 'chatbubbles-outline', label: $localize`Messages` },
    { id: 'cart', icon: 'cart-outline', label: $localize`Cart` },
    { id: 'account', icon: 'person-outline', label: $localize`Account` },
  ];
}
