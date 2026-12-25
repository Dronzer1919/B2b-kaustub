import { Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonProgressBar,
  IonRouterLink,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTextarea,
  IonTitle,
  IonToolbar,
  NavController,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular';
import { Category, ProductInput, ProductStore } from '../../core/data/product.store';
import { SessionStore } from '../../core/data/session.store';
import { asAppError } from '../../core/http/app-error';
import { CameraService } from '../../core/platform/camera.service';
import { DraftStorage } from '../../core/platform/draft-storage.service';

type Field = Exclude<keyof ProductInput, 'photo'>;
type Draft = ProductInput & { step: number };

const STEPS: Field[][] = [
  ['name', 'category', 'description'],
  ['price', 'currency', 'moq', 'unit', 'leadTimeDays'],
];

@Component({
  selector: 'app-item-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonItem,
    IonList,
    IonProgressBar,
    IonRouterLink,
    IonSelect,
    IonSelectOption,
    IonText,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  styles: `
    img {
      max-width: 100%;
      height: auto;
    }
    .actions {
      display: flex;
      gap: var(--app-space-2);
      justify-content: space-between;
    }
  `,
  templateUrl: './item-form.page.html',
})
export class ItemFormPage implements ViewWillEnter {
  /** Set when editing. */
  readonly id = input<string>();

  protected readonly session = inject(SessionStore);
  private readonly products = inject(ProductStore);
  private readonly drafts = inject(DraftStorage);
  private readonly camera = inject(CameraService);
  private readonly nav = inject(NavController);
  private readonly toasts = inject(ToastController);

  // The rules come from the ProductInput schema in the contract.
  readonly form = new FormGroup({
    name: text([Validators.required, Validators.minLength(3), Validators.maxLength(80)]),
    category: new FormControl<Category>('electronics', { nonNullable: true }),
    description: text([Validators.required, Validators.maxLength(500)]),
    price: numeric(0.01),
    currency: new FormControl('USD', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Z]{3}$/)],
    }),
    moq: numeric(1),
    unit: text([Validators.required, Validators.maxLength(20)]),
    leadTimeDays: numeric(0),
  });
  readonly step = signal(1);
  readonly errors = signal<Partial<Record<Field, string>>>({});
  protected readonly photo = signal<string | null>(null);
  protected readonly failure = signal('');
  protected readonly busy = signal(false);
  private loadedKey: string | null = null;

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => void this.saveDraft());
  }

  async ionViewWillEnter(): Promise<void> {
    const key = this.draftKey();
    if (this.loadedKey === key) return;
    const draft = await this.drafts.get<Draft>(key);
    const id = this.id();
    try {
      const source = draft ?? (id ? await this.products.get(id) : null);
      if (source) {
        this.form.patchValue(source, { emitEvent: false });
        this.photo.set(source.photo);
        this.step.set(draft?.step ?? 1);
      }
      this.loadedKey = key;
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  next(): void {
    if (this.check(STEPS[this.step() - 1])) {
      this.step.update((step) => step + 1);
      void this.saveDraft();
    }
  }

  protected previous(): void {
    this.step.update((step) => step - 1);
    void this.saveDraft();
  }

  protected async addPhoto(): Promise<void> {
    this.failure.set('');
    try {
      const photo = await this.camera.takePhoto();
      if (!photo) return;
      this.photo.set(photo);
      await this.saveDraft();
    } catch {
      this.failure.set(
        $localize`No photo was added. Allow camera access in the device settings and try again.`,
      );
    }
  }

  async save(): Promise<void> {
    if (this.busy() || !this.check(STEPS.flat())) return this.showFirstError();
    this.busy.set(true);
    this.failure.set('');
    try {
      const value = this.form.getRawValue();
      const input: ProductInput = {
        ...value,
        price: Number(value.price),
        moq: Number(value.moq),
        leadTimeDays: Number(value.leadTimeDays),
        photo: this.photo(),
      };
      const product = await this.products.save(input, this.id() ?? null);
      await this.drafts.remove(this.draftKey());
      this.loadedKey = null;
      this.form.reset(undefined, { emitEvent: false });
      this.photo.set(null);
      this.step.set(1);
      const toast = await this.toasts.create({ message: $localize`Saved.`, duration: 2000 });
      await toast.present();
      await this.nav.navigateRoot(['/catalog', product.id]);
    } catch (error) {
      const appError = asAppError(error);
      this.errors.set(appError.fields);
      this.failure.set(
        appError.kind === 'offline'
          ? $localize`You are offline. Your draft is saved on this device.`
          : appError.message,
      );
      this.showFirstError();
    } finally {
      this.busy.set(false);
    }
  }

  private check(fields: Field[]): boolean {
    const errors: Partial<Record<Field, string>> = {};
    for (const field of fields) {
      if (this.form.controls[field].invalid) errors[field] = messages[field];
    }
    this.errors.set(errors);
    return !Object.keys(errors).length;
  }

  private showFirstError(): void {
    const index = STEPS.findIndex((fields) => fields.some((field) => this.errors()[field]));
    if (index >= 0) this.step.set(index + 1);
  }

  private draftKey(): string {
    return `${this.session.user()?.id}:${this.id() ?? 'new'}`;
  }

  private async saveDraft(): Promise<void> {
    if (!this.session.user()) return;
    const draft: Draft = {
      ...this.form.getRawValue(),
      price: this.form.controls.price.value as number,
      moq: this.form.controls.moq.value as number,
      leadTimeDays: this.form.controls.leadTimeDays.value as number,
      photo: this.photo(),
      step: this.step(),
    };
    await this.drafts.set(this.draftKey(), draft);
  }
}

const messages: Record<Field, string> = {
  name: $localize`Use 3 to 80 characters.`,
  category: $localize`Choose a category.`,
  description: $localize`Use 1 to 500 characters.`,
  price: $localize`Enter a price of at least 0.01.`,
  currency: $localize`Use a 3-letter code, such as USD.`,
  moq: $localize`Enter 1 or more.`,
  unit: $localize`Use 1 to 20 characters.`,
  leadTimeDays: $localize`Enter 0 or more days.`,
};

function text(validators: (typeof Validators)['required'][]) {
  return new FormControl('', { nonNullable: true, validators });
}

function numeric(min: number) {
  return new FormControl<number | null>(null, [Validators.required, Validators.min(min)]);
}
