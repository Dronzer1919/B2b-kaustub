import { Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { gridOutline, homeOutline, personOutline } from 'ionicons/icons';

@Component({
  selector: 'app-tabs',
  imports: [IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs],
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
        <ion-tab-button tab="home" href="/home">
          <ion-icon name="home-outline" aria-hidden="true" />
          <ion-label i18n>Home</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="catalog" href="/catalog">
          <ion-icon name="grid-outline" aria-hidden="true" />
          <ion-label i18n>Catalog</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="account" href="/account">
          <ion-icon name="person-outline" aria-hidden="true" />
          <ion-label i18n>Account</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {
  constructor() {
    addIcons({ homeOutline, gridOutline, personOutline });
  }
}
