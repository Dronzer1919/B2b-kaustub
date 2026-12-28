import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonRouterLinkWithHref,
  IonText,
  IonTitle,
  IonToolbar,
  NavController,
} from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { asAppError } from '../../core/http/app-error';

@Component({
  selector: 'app-sign-in',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    IonRouterLinkWithHref,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonItem,
    IonList,
    IonText,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/account" /></ion-buttons>
        <ion-title i18n>Sign in</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <form
        class="app-column ion-padding card ion-margin-top"
        [formGroup]="form"
        (ngSubmit)="submit()"
        novalidate
      >
        <h1 i18n>Welcome back</h1>
        <div class="row">
          <button type="button" class="chip" (click)="demo('buyer')" i18n>Fill demo buyer</button>
          <button type="button" class="chip" (click)="demo('supplier')" i18n>
            Fill demo supplier
          </button>
          <button type="button" class="chip" (click)="demo('manufacturer')" i18n>
            Fill demo manufacturer
          </button>
          <button type="button" class="chip" (click)="demo('admin')" i18n>Fill demo admin</button>
        </div>
        <ion-list>
          <ion-item>
            <ion-input
              formControlName="email"
              type="email"
              autocomplete="email"
              label="Email"
              i18n-label
              labelPlacement="stacked"
              [errorText]="errors().email"
              [class.ion-invalid]="!!errors().email"
              [class.ion-touched]="!!errors().email"
            />
          </ion-item>
          <ion-item>
            <ion-input
              formControlName="password"
              type="password"
              autocomplete="current-password"
              label="Password"
              i18n-label
              labelPlacement="stacked"
              [errorText]="errors().password"
              [class.ion-invalid]="!!errors().password"
              [class.ion-touched]="!!errors().password"
            />
          </ion-item>
        </ion-list>
        @if (failure()) {
          <ion-text color="danger"
            ><p role="alert">{{ failure() }}</p></ion-text
          >
        }
        <ion-button type="submit" expand="block" [disabled]="busy()">
          @if (busy()) {
            <span i18n>Signing in…</span>
          } @else {
            <span i18n>Sign in</span>
          }
        </ion-button>
        <p class="ion-text-center">
          <a routerLink="/register" i18n>New here? Create a buyer account</a>
        </p>
      </form>
    </ion-content>
  `,
})
export class SignInPage {
  readonly returnUrl = input<string>();

  private readonly session = inject(SessionStore);
  private readonly nav = inject(NavController);

  // The rules come from the Credentials schema in the contract.
  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)],
    }),
  });
  readonly errors = signal({ email: '', password: '' });
  readonly failure = signal('');
  protected readonly busy = signal(false);

  /** The accounts of the local mock, listed in the README. */
  protected demo(role: 'buyer' | 'supplier' | 'manufacturer' | 'admin'): void {
    this.form.setValue({ email: `${role}@example.com`, password: 'password123' });
  }

  async submit(): Promise<void> {
    const { email, password } = this.form.controls;
    this.errors.set({
      email: email.valid ? '' : $localize`Enter a valid email address.`,
      password: password.valid ? '' : $localize`Use at least 8 characters.`,
    });
    this.failure.set('');
    if (this.form.invalid || this.busy()) return;

    this.busy.set(true);
    try {
      await this.session.signIn(this.form.getRawValue());
      this.form.reset();
      const target = this.returnUrl();
      // Only paths inside the app, never another site.
      const user = this.session.user();
      // A manufacturer without a company goes straight to the registration steps.
      const home =
        user?.role === 'supplier' && !user.supplierId ? '/manufacturer/register' : '/account';
      const safe = target?.startsWith('/') && !target.startsWith('//') ? target : home;
      await this.nav.navigateRoot(safe);
    } catch (error) {
      this.failure.set(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
