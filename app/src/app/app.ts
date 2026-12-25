import { Component, afterNextRender, inject, viewChild } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  cartOutline,
  chatbubblesOutline,
  gridOutline,
  homeOutline,
  personOutline,
} from 'ionicons/icons';
import { CartStore } from './core/data/cart.store';
import { ThemeStore } from './core/data/theme.store';
import { AppShellService } from './core/platform/app-shell.service';

@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet],
  template: `
    <ion-app>
      <ion-router-outlet />
    </ion-app>
  `,
})
export class App {
  private readonly outlet = viewChild.required(IonRouterOutlet);

  constructor() {
    addIcons({
      cartOutline,
      chatbubblesOutline,
      gridOutline,
      homeOutline,
      personOutline,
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
