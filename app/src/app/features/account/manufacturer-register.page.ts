import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { IonContent, IonHeader, IonIcon, NavController, ViewWillEnter } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cloudUploadOutline } from 'ionicons/icons';
import { ApplicationStore, RegistrationFee } from '../../core/data/application.store';
import { SessionStore } from '../../core/data/session.store';
import { asAppError } from '../../core/http/app-error';
import { SiteHeader } from '../../layout/site-header';
import { DESTINATIONS } from '../../shared/brand';
import { TagInput } from '../../shared/ui/wizard/tag-input';
import { Draft, UploadPanel, draftProblem } from '../../shared/ui/wizard/upload-panel';

/** Details, documents, payment, submit. Nothing is sent until the last step. */
@Component({
  selector: 'app-manufacturer-register',
  imports: [CurrencyPipe, SiteHeader, TagInput, UploadPanel, IonContent, IonHeader, IonIcon],
  styleUrls: [
    '../../shared/ui/wizard/frame.css',
    '../../shared/ui/wizard/fields.css',
    '../../shared/ui/wizard/upload.css',
    '../../shared/ui/wizard/modal.css',
  ],
  template: `
    <ion-header><app-site-header /></ion-header>
    <ion-content />
    <div class="wz-overlay" role="dialog" aria-modal="true" aria-label="Register as a manufacturer">
      <form
        #form
        class="wz"
        (submit)="$event.preventDefault(); next(form)"
        (input)="typed($event)"
        (reset)="lengths.set({})"
        novalidate
      >
        <header class="wz-head">
          <span class="wz-icon"><ion-icon name="cloud-upload-outline" /></span>
          <div>
            <h1 i18n>Register as a manufacturer</h1>
            @if (hasAccount()) {
              <p i18n>Signed in as {{ session.user()?.email }}.</p>
            } @else {
              <p i18n>Add your company and documents to start selling.</p>
            }
          </div>
          <button type="button" class="wz-close" aria-label="Close" (click)="cancel()">✕</button>
        </header>

        <ol class="wz-steps" aria-label="Steps" i18n-aria-label>
          @for (s of steps; track s.label; let i = $index) {
            <li [class.done]="passed(i)" [attr.aria-current]="active(i) ? 'step' : null">
              <button
                type="button"
                class="wz-dot"
                [disabled]="step() < 2 || step() <= i"
                [attr.aria-label]="s.label"
                (click)="goTo(i)"
              >
                {{ step() >= 2 && step() > i ? '✓' : i + 1 }}
              </button>
              <div>
                <strong>{{ s.label }}</strong>
                <small>{{ s.hint }}</small>
              </div>
            </li>
          }
        </ol>

        <div class="wz-body wz-scroll">
          <div class="split" [hidden]="step() !== 0">
            <div class="wz-panel side">
              <app-upload-panel [(files)]="documents" [(error)]="documentError" />
            </div>
            <div class="wz-panel" data-step="0">
              <div class="wz-pair">
                @for (f of details(); track f.name) {
                  <label class="field" [class.wide]="f.wide" [class.bad]="errors()[f.name]">
                    <span>
                      {{ f.label }}
                      <span class="req" aria-hidden="true">*</span>
                    </span>
                    <input
                      [name]="f.name"
                      [type]="f.type"
                      [required]="f.required"
                      [attr.minlength]="f.min ?? null"
                      [attr.min]="f.type === 'number' ? 0 : null"
                      [attr.maxlength]="f.name === 'name' ? 80 : null"
                      [autocomplete]="f.auto"
                    />
                    @if (f.name === 'name') {
                      <span class="count" aria-hidden="true">{{ lengths()['name'] ?? 0 }}/80</span>
                    }
                    @if (errors()[f.name]) {
                      <span class="error">{{ errors()[f.name] }}</span>
                    }
                  </label>
                }
              </div>
              <div class="wz-pair">
                <label class="field">
                  <span i18n>Category</span>
                  <select name="category">
                    <option value="electronics" i18n>Electronics</option>
                    <option value="grocery" i18n>Grocery</option>
                  </select>
                </label>
                <label class="field">
                  <span i18n>Employees</span>
                  <select name="employees">
                    <option>1-10</option>
                    <option selected>11-50</option>
                    <option>51-200</option>
                    <option>201-500</option>
                    <option>500+</option>
                  </select>
                </label>
              </div>
              <div>
                <span class="label" i18n>Ships to</span>
                <span class="req" aria-hidden="true">*</span>
                <div class="choices">
                  @for (d of destinations; track d) {
                    <label class="choice">
                      <input type="checkbox" name="shipsTo" [value]="d" /> {{ d }}
                    </label>
                  }
                </div>
                @if (errors()['shipsTo']) {
                  <span class="error">{{ errors()['shipsTo'] }}</span>
                }
              </div>
              <div class="field">
                <span i18n>Capabilities</span>
                <app-tag-input name="capabilities" label="Capabilities" />
              </div>
              <div class="field">
                <span i18n>Certifications</span>
                <app-tag-input name="certifications" label="Certifications" />
              </div>
              <label class="field" [class.bad]="errors()['about']">
                <span>
                  <ng-container i18n>About your company</ng-container>
                  <span class="req" aria-hidden="true">*</span>
                </span>
                <textarea name="about" rows="4" maxlength="500" required></textarea>
                <span class="count" aria-hidden="true">{{ lengths()['about'] ?? 0 }}/500</span>
                @if (errors()['about']) {
                  <span class="error">{{ errors()['about'] }}</span>
                }
              </label>
            </div>
          </div>

          <fieldset class="wz-grid plain" [hidden]="step() !== 2">
            <div class="wz-panel">
              <span class="label" i18n>One-time registration fee</span>
              @if (fee(); as f) {
                <span class="amount">{{ f.amount | currency: f.currency }}</span>
              }
              <span class="meta" i18n>
                Demonstration: the payment is simulated and no money is taken.
              </span>
            </div>
            <div class="wz-panel">
              <span class="label" i18n>Payment method</span>
              <div class="choices">
                @for (m of methods; track m.id) {
                  <label class="choice">
                    <input
                      type="radio"
                      name="paymentMethod"
                      [value]="m.id"
                      [checked]="paymentMethod() === m.id"
                      (change)="paymentMethod.set(m.id)"
                    />
                    {{ m.label }}
                  </label>
                }
              </div>
            </div>
          </fieldset>

          <div class="wz-panel" [hidden]="step() !== 3">
            <dl class="review">
              @for (row of summary(); track row.label) {
                <dt>{{ row.label }}</dt>
                <dd>{{ row.value || '—' }}</dd>
              }
            </dl>
            <span class="meta" i18n>
              An administrator reviews your registration before buyers see it.
            </span>
          </div>

          @if (failure()) {
            <p role="alert" class="error">{{ failure() }}</p>
          }
        </div>

        <footer class="wz-foot">
          @if (step() > 0) {
            <button type="button" class="wz-btn" (click)="back()" i18n>Back</button>
          } @else {
            <button type="button" class="wz-btn" (click)="cancel()" i18n>Cancel</button>
          }
          <button type="submit" class="wz-btn primary" [disabled]="busy()">
            {{ step() === 2 ? payLabel : step() === 3 ? submitLabel : nextLabel }} →
          </button>
        </footer>
      </form>
    </div>
  `,
})
export class ManufacturerRegisterPage implements ViewWillEnter {
  protected readonly session = inject(SessionStore);
  /** A manufacturer who is signed in but has no company yet adds only the company. */
  protected readonly hasAccount = computed(() => {
    const user = this.session.user();
    return user?.role === 'supplier' && !user.supplierId;
  });
  private readonly applications = inject(ApplicationStore);
  private readonly nav = inject(NavController);

  protected readonly step = signal(0);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly failure = signal('');
  protected readonly busy = signal(false);
  protected readonly fee = signal<RegistrationFee | null>(null);
  protected readonly paymentMethod = signal('card');
  protected readonly documents = signal<Draft[]>([]);
  protected readonly documentError = signal('');
  /** Characters typed, by field name. */
  protected readonly lengths = signal<Record<string, number>>({});
  protected readonly methods = [
    { id: 'card', label: $localize`Card` },
    { id: 'bank', label: $localize`Bank transfer` },
    { id: 'upi', label: 'UPI' },
  ];
  protected readonly summary = signal<{ label: string; value: string }[]>([]);
  protected readonly destinations = DESTINATIONS;
  protected readonly steps = [
    { label: $localize`Details`, hint: $localize`Your company` },
    { label: $localize`Documents`, hint: $localize`Upload your files` },
    { label: $localize`Payment`, hint: $localize`Registration fee` },
    { label: $localize`Submit`, hint: $localize`Review and send` },
  ];
  protected readonly nextLabel = $localize`Continue`;
  protected readonly payLabel = $localize`Pay (simulated) and continue`;
  protected readonly submitLabel = $localize`Submit registration`;
  private readonly allDetails = [
    this.field('contactName', $localize`Your name`, 'text', true, 'name', 2),
    this.field('email', $localize`Business email`, 'email', true, 'email'),
    this.field('password', $localize`Password`, 'password', true, 'new-password', 8),
    this.field('name', $localize`Company name`, 'text', true, 'organization', 2),
    this.field('country', $localize`Country`, 'text', true, 'country-name', 2),
    this.field('city', $localize`City`, 'text', true, 'address-level2', 2),
    this.field('years', $localize`Years trading`, 'number', true, 'off'),
    this.field('factorySize', $localize`Floor space (m²)`, 'number', true, 'off'),
  ];

  private readonly accountFields = ['contactName', 'email', 'password'];
  protected readonly details = computed(() =>
    this.hasAccount()
      ? this.allDetails.filter((f) => !this.accountFields.includes(f.name))
      : this.allDetails,
  );

  constructor() {
    addIcons({ cloudUploadOutline });
  }

  async ionViewWillEnter(): Promise<void> {
    try {
      this.fee.set(await this.applications.fee());
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  /** The files and the details share the first screen, so steps 0 and 1 are both on it. */
  protected active(i: number): boolean {
    return this.step() === 0 ? i < 2 : this.step() === i;
  }

  protected passed(i: number): boolean {
    return this.step() === 0 ? i === 0 : this.step() > i;
  }

  protected back(): void {
    this.goTo(this.step() - 1);
  }

  protected goTo(step: number): void {
    this.failure.set('');
    this.step.set(step < 2 ? 0 : step);
  }

  protected cancel(): void {
    void this.nav.navigateBack('/home');
  }

  /** Counts characters and clears the error of the field being corrected. */
  protected typed(event: Event): void {
    const { name, value } = event.target as HTMLInputElement;
    if (!name) return;
    this.lengths.update((all) => ({ ...all, [name]: value.length }));
    if (this.errors()[name])
      this.errors.update((all) =>
        Object.fromEntries(Object.entries(all).filter(([key]) => key !== name)),
      );
  }

  protected async next(form: HTMLFormElement): Promise<void> {
    this.failure.set('');
    this.errors.set({});
    if (this.step() === 0) {
      // Both sides are checked, so every problem shows at once.
      const details = this.detailsValid(form);
      const documents = this.documentsValid();
      if (details && documents) this.step.set(2);
      return;
    }
    if (this.step() === 2) {
      this.step.set(3);
      this.summary.set(this.review(form));
      return;
    }
    await this.submit(form);
  }

  private field(
    name: string,
    label: string,
    type: string,
    required: boolean,
    auto: string,
    min?: number,
  ) {
    const wide = ['contactName', 'email', 'password', 'name'].includes(name);
    return { name, label, type, required, auto, min, wide };
  }

  private detailsValid(form: HTMLFormElement): boolean {
    const invalid = [
      ...form.querySelectorAll<HTMLInputElement>(
        '[data-step="0"] input:invalid, [data-step="0"] textarea:invalid',
      ),
    ];
    const errors: Record<string, string> = {};
    for (const field of invalid) errors[field.name] = field.validationMessage;
    if (!new FormData(form).getAll('shipsTo').length)
      errors['shipsTo'] = $localize`Choose at least one destination.`;
    this.errors.set(errors);
    invalid[0]?.focus();
    return !Object.keys(errors).length;
  }

  private documentsValid(): boolean {
    const all = this.documents();
    const problem = all.length ? draftProblem(all) : $localize`Add at least one document.`;
    this.documentError.set(problem);
    return !problem;
  }

  private review(form: HTMLFormElement): { label: string; value: string }[] {
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '');
    const fee = this.fee();
    return [
      { label: $localize`Company`, value: value('name') },
      { label: $localize`Location`, value: `${value('city')}, ${value('country')}` },
      {
        label: $localize`Contact`,
        value: this.hasAccount()
          ? (this.session.user()?.email ?? '')
          : `${value('contactName')}, ${value('email')}`,
      },
      { label: $localize`Ships to`, value: data.getAll('shipsTo').join(', ') },
      {
        label: $localize`Documents`,
        value: this.documents()
          .map((d) => d.name)
          .join(', '),
      },
      {
        label: $localize`Fee`,
        value: `${fee?.currency ?? ''} ${fee?.amount ?? ''} (${this.paymentMethod()})`,
      },
    ];
  }

  private async submit(form: HTMLFormElement): Promise<void> {
    if (this.busy()) return;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    const list = (name: string) =>
      value(name)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    this.busy.set(true);
    try {
      const application = {
        company: {
          name: value('name'),
          category: value('category') as 'electronics' | 'grocery',
          country: value('country'),
          city: value('city'),
          about: value('about'),
          employees: value('employees'),
          years: Number(value('years')),
          factorySize: Number(value('factorySize')),
          capabilities: list('capabilities'),
          certifications: list('certifications'),
          shipsTo: data.getAll('shipsTo').map(String),
        },
        documents: this.documents().map((d) => ({ name: d.name.trim(), content: d.content })),
        paymentMethod: value('paymentMethod') as 'card' | 'bank' | 'upi',
      };
      if (this.hasAccount()) this.session.update(await this.applications.onboard(application));
      else
        await this.session.applyAsManufacturer({
          ...application,
          contactName: value('contactName'),
          email: value('email'),
          password: String(data.get('password') ?? ''),
        });
      form.reset();
      this.documents.set([]);
      this.step.set(0);
      await this.nav.navigateRoot('/console');
    } catch (error) {
      const appError = asAppError(error);
      const fields = appError.fields as Record<string, string>;
      this.errors.set(fields);
      this.documentError.set(fields['documents'] ?? '');
      this.failure.set(appError.message);
      // Go back to the first step that has something to correct.
      const keys = Object.keys(fields);
      if (keys.some((k) => k !== 'paymentMethod')) this.step.set(0);
    } finally {
      this.busy.set(false);
    }
  }
}
