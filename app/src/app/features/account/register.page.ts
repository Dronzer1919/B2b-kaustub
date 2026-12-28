import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonRouterLinkWithHref, NavController } from '@ionic/angular';
import { SessionStore } from '../../core/data/session.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';

@Component({
  selector: 'app-register',
  imports: [RouterLink, SiteHeader, IonContent, IonHeader, IonRouterLinkWithHref],
  styles: `
    form {
      display: grid;
      gap: var(--app-space-3);
      max-width: 440px;
      margin: 0 auto;
    }
    .error {
      color: var(--ion-color-danger);
      font-weight: 400;
    }
  `,
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content>
      <main class="ion-padding">
        <form #form class="panel" (submit)="$event.preventDefault(); submit(form)" novalidate>
          <h1 class="page-title" i18n>Create a buyer account</h1>
          @for (f of fields; track f.name) {
            <label class="field">
              <span>{{ f.label }}</span>
              <input [name]="f.name" [type]="f.type" [autocomplete]="f.auto" />
              @if (errors()[f.name]) {
                <span class="error">{{ errors()[f.name] }}</span>
              }
            </label>
          }
          @if (failure()) {
            <p role="alert">{{ failure() }}</p>
          }
          <button type="submit" class="btn" [disabled]="busy()" i18n>Create account</button>
          <a routerLink="/manufacturer/register" i18n>Are you a manufacturer? Register here</a>
          <p class="muted" i18n>Demonstration: do not use a real password.</p>
        </form>
      </main>
    </ion-content>
  `,
})
export class RegisterPage {
  private readonly session = inject(SessionStore);
  private readonly nav = inject(NavController);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly failure = signal('');
  protected readonly busy = signal(false);
  protected readonly fields = [
    { name: 'name', label: $localize`Your name`, type: 'text', auto: 'name' },
    { name: 'company', label: $localize`Company`, type: 'text', auto: 'organization' },
    { name: 'email', label: $localize`Business email`, type: 'email', auto: 'email' },
    { name: 'password', label: $localize`Password`, type: 'password', auto: 'new-password' },
  ];

  protected async submit(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '');
    this.busy.set(true);
    this.errors.set({});
    this.failure.set('');
    try {
      await this.session.register({
        name: value('name'),
        company: value('company'),
        email: value('email'),
        password: value('password'),
      });
      form.reset();
      await this.nav.navigateRoot('/home');
    } catch (error) {
      const appError = asAppError(error);
      this.errors.set(appError.fields as Record<string, string>);
      this.failure.set(appError.message);
    } finally {
      this.busy.set(false);
    }
  }
}
