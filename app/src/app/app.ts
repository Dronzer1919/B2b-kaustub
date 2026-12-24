import { Component, afterNextRender, inject, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
  IonApp,
  IonContent,
  IonHeader,
  IonItem,
  IonList,
  IonMenu,
  IonRouterLink,
  IonRouterOutlet,
  IonSplitPane,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { ThemeStore } from './core/data/theme.store';
import { AppShellService } from './core/platform/app-shell.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    IonApp,
    IonContent,
    IonHeader,
    IonItem,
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
    .active {
      --color: var(--ion-color-primary);
      font-weight: 600;
    }
  `,
  template: `
    <ion-app>
      <ion-split-pane contentId="main" when="lg">
        <ion-menu contentId="main" [swipeGesture]="false">
          <ion-header>
            <ion-toolbar><ion-title>App</ion-title></ion-toolbar>
          </ion-header>
          <ion-content>
            <nav aria-label="Main" i18n-aria-label>
              <ion-list>
                @for (link of links; track link.path) {
                  <ion-item [routerLink]="link.path" routerLinkActive="active" button>
                    {{ link.label }}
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
  protected readonly links = [
    { path: '/home', label: $localize`Home` },
    { path: '/catalog', label: $localize`Catalog` },
    { path: '/account', label: $localize`Account` },
  ];
  private readonly outlet = viewChild.required(IonRouterOutlet);

  constructor() {
    const shell = inject(AppShellService);
    void inject(ThemeStore).init();
    afterNextRender(() => {
      shell.exitOnBackFromRoot(() => this.outlet().canGoBack());
      void shell.hideSplash();
    });
  }
}
