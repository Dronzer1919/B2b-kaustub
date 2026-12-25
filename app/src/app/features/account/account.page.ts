import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AlertController,
  IonButton,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonRouterLink,
  IonSelect,
  IonSelectOption,
} from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { ThemeStore } from '../../core/data/theme.store';
import { SiteHeader } from '../../layout/site-header';
import { AppShellService } from '../../core/platform/app-shell.service';

@Component({
  selector: 'app-account',
  imports: [
    RouterLink,
    IonButton,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonRouterLink,
    IonSelect,
    IonSelectOption,
    SiteHeader,
  ],
  template: `
    <ion-header>
      <app-site-header />
    </ion-header>
    <ion-content>
      <div class="app-column ion-padding">
        <h1 class="page-title" i18n>My account</h1>
        <div class="grid">
          <a class="card lift" routerLink="/requests"><strong i18n>Quote requests</strong></a>
          <a class="card lift" routerLink="/orders"><strong i18n>Orders</strong></a>
          <a class="card lift" routerLink="/messages"><strong i18n>Messages</strong></a>
          <a class="card lift" routerLink="/console"><strong i18n>Business console</strong></a>
        </div>
        <ion-list class="card ion-margin-top">
          @if (session.user(); as user) {
            <ion-item>
              <ion-label>
                <h2>{{ user.name }}</h2>
                <p>{{ user.email }} · {{ user.role }}</p>
              </ion-label>
            </ion-item>
          }
          <ion-item>
            <ion-select
              label="Theme"
              i18n-label
              interface="popover"
              [value]="theme.choice()"
              (ionChange)="theme.set($event.detail.value)"
            >
              <ion-select-option value="system" i18n>System</ion-select-option>
              <ion-select-option value="light" i18n>Light</ion-select-option>
              <ion-select-option value="dark" i18n>Dark</ion-select-option>
            </ion-select>
          </ion-item>
          <ion-item>
            <ion-label i18n>Version</ion-label>
            <ion-label slot="end">{{ version() }}</ion-label>
          </ion-item>
        </ion-list>
        <div class="ion-padding">
          @if (session.user()) {
            <ion-button expand="block" fill="outline" (click)="signOut()" i18n>Sign out</ion-button>
          } @else {
            <ion-button expand="block" routerLink="/sign-in" i18n>Sign in</ion-button>
          }
        </div>
      </div>
    </ion-content>
  `,
})
export class AccountPage {
  protected readonly session = inject(SessionStore);
  protected readonly theme = inject(ThemeStore);
  private readonly alerts = inject(AlertController);
  protected readonly version = signal('');

  constructor() {
    void inject(AppShellService)
      .version()
      .then((version) => this.version.set(version));
  }

  protected async signOut(): Promise<void> {
    const alert = await this.alerts.create({
      header: $localize`Sign out?`,
      buttons: [
        { text: $localize`Cancel`, role: 'cancel' },
        { text: $localize`Sign out`, role: 'destructive', handler: () => this.session.signOut() },
      ],
    });
    await alert.present();
  }
}
