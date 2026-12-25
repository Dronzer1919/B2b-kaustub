import { Component, afterNextRender, inject, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
  IonApp,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonMenu,
  IonRouterLink,
  IonRouterOutlet,
  IonSplitPane,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  businessOutline,
  cartOutline,
  chatbubblesOutline,
  gridOutline,
  homeOutline,
  personOutline,
  receiptOutline,
} from 'ionicons/icons';
import { CartStore } from './core/data/cart.store';
import { ThemeStore } from './core/data/theme.store';
import { AppShellService } from './core/platform/app-shell.service';
import { BRAND } from './shared/brand';

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    IonApp,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonMenu,
    IonRouterLink,
    IonRouterOutlet,
    IonSplitPane,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    ion-split-pane {
      --side-max-width: 260px;
    }
    ion-item {
      margin: 4px 10px;
      --border-radius: 12px;
    }
    .active {
      --background: var(--app-accent-soft);
      --color: var(--ion-color-primary);
      font-weight: 700;
    }
  `,
  template: `
    <ion-app>
      <ion-split-pane contentId="main" when="lg">
        <ion-menu contentId="main" [swipeGesture]="false">
          <ion-header>
            <ion-toolbar
              ><ion-title>{{ brand }}</ion-title></ion-toolbar
            >
          </ion-header>
          <ion-content>
            <nav aria-label="Main" i18n-aria-label>
              <ion-list lines="none">
                @for (link of links; track link.path) {
                  <ion-item
                    [routerLink]="link.path"
                    routerLinkActive="active"
                    button
                    [detail]="false"
                  >
                    <ion-icon [name]="link.icon" slot="start" aria-hidden="true" />
                    <ion-label>{{ link.label }}</ion-label>
                  </ion-item>
                }
              </ion-list>
            </nav>
          </ion-content>
        </ion-menu>
        <ion-router-outlet id="main" />
      </ion-split-pane>
    </ion-app>
  `,
})
export class App {
  protected readonly brand = BRAND;
  protected readonly links = [
    { path: '/home', icon: 'home-outline', label: $localize`Home` },
    { path: '/catalog', icon: 'grid-outline', label: $localize`Catalog` },
    { path: '/suppliers', icon: 'business-outline', label: $localize`Suppliers` },
    { path: '/requests', icon: 'chatbubbles-outline', label: $localize`Quote requests` },
    { path: '/cart', icon: 'cart-outline', label: $localize`Cart` },
    { path: '/orders', icon: 'receipt-outline', label: $localize`Orders` },
    { path: '/account', icon: 'person-outline', label: $localize`Account` },
  ];
  private readonly outlet = viewChild.required(IonRouterOutlet);

  constructor() {
    addIcons({
      businessOutline,
      cartOutline,
      chatbubblesOutline,
      gridOutline,
      homeOutline,
      personOutline,
      receiptOutline,
    });
    const shell = inject(AppShellService);
    void inject(ThemeStore).init();
    void inject(CartStore).load();
    afterNextRender(() => {
      shell.exitOnBackFromRoot(() => this.outlet().canGoBack());
      void shell.hideSplash();
    });
  }
}
