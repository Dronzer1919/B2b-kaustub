import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  NavController,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cloudUploadOutline } from 'ionicons/icons';
import { Category, Product, ProductInput, ProductStore } from '../../core/data/product.store';
import { SessionStore } from '../../core/data/session.store';
import { TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { CameraService } from '../../core/platform/camera.service';
import { DraftStorage } from '../../core/platform/draft-storage.service';

const MAX_IMAGES = 6;
const MAX_BREAKS = 5;

type Control = Exclude<keyof ProductInput, 'photo' | 'images' | 'priceBreaks'>;
type Field = Control | 'images' | 'priceBreaks';

/** A bulk price as typed, possibly half filled. */
interface Break {
  minQty: number | null;
  unitPrice: number | null;
}

interface Draft extends Partial<Omit<ProductInput, 'priceBreaks'>> {
  step: number;
  priceBreaks?: Break[];
}

const STEPS: Field[][] = [
  ['supplierId', 'name', 'category', 'description'],
  ['price', 'currency', 'moq', 'unit', 'leadTimeDays', 'priceBreaks'],
  ['images'],
];

/** Adds or edits a product, as a page of its own or as a pop-up over the console. */
@Component({
  selector: 'app-item-form',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
  ],
  host: { '(document:keydown.escape)': 'escape()' },
  styleUrls: [
    '../../shared/ui/wizard/frame.css',
    '../../shared/ui/wizard/fields.css',
    '../../shared/ui/wizard/modal.css',
    '../../shared/ui/wizard/upload.css',
    './item-form.page.css',
  ],
  templateUrl: './item-form.page.html',
})
export class ItemFormPage implements OnInit, ViewWillEnter {
  /** Set when editing. */
  readonly id = input<string>();
  /** Shown as a pop-up, which reports back instead of navigating. */
  readonly modal = input(false);
  /** The manufacturer an administrator starts with. */
  readonly forSupplier = input<string>();
  readonly saved = output<Product>();
  readonly cancelled = output<void>();

  protected readonly session = inject(SessionStore);
  private readonly products = inject(ProductStore);
  private readonly trade = inject(TradeStore);
  private readonly drafts = inject(DraftStorage);
  private readonly camera = inject(CameraService);
  private readonly nav = inject(NavController);
  private readonly toasts = inject(ToastController);

  // The rules come from the ProductInput schema in the contract.
  readonly form = new FormGroup({
    supplierId: new FormControl('', { nonNullable: true }),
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
  readonly breaks = signal<Break[]>([]);
  protected readonly images = signal<string[]>([]);
  protected readonly dragging = signal(false);
  protected readonly failure = signal('');
  protected readonly busy = signal(false);
  protected readonly suppliers = signal<{ id: string; name: string }[]>([]);
  /** Only an administrator chooses the manufacturer, and only for a new product. */
  protected readonly picksSupplier = computed(
    () => this.session.user()?.role === 'admin' && !this.id(),
  );
  protected readonly maxImages = MAX_IMAGES;
  protected readonly maxBreaks = MAX_BREAKS;
  protected readonly steps = [
    { label: $localize`Details`, hint: $localize`What you sell` },
    { label: $localize`Pricing`, hint: $localize`Price and bulk discounts` },
    { label: $localize`Images`, hint: $localize`Show the product` },
  ];
  private loadedKey: string | null = null;

  constructor() {
    addIcons({ cloudUploadOutline });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => void this.saveDraft());
  }

  ngOnInit(): void {
    // A pop-up is not a page, so Ionic sends it no view events.
    if (this.modal()) void this.ionViewWillEnter();
  }

  async ionViewWillEnter(): Promise<void> {
    if (this.picksSupplier()) void this.loadSuppliers();
    const key = this.draftKey();
    if (this.loadedKey !== key) await this.load(key);
    const chosen = this.forSupplier();
    if (chosen) this.form.controls.supplierId.setValue(chosen);
  }

  private async load(key: string): Promise<void> {
    const draft = await this.drafts.get<Draft>(key);
    const id = this.id();
    try {
      if (draft) {
        this.form.patchValue(draft, { emitEvent: false });
        this.images.set(draft.images ?? (draft.photo ? [draft.photo] : []));
        this.breaks.set(draft.priceBreaks ?? []);
        this.step.set(draft.step);
      } else if (id) {
        const product = await this.products.get(id);
        this.form.patchValue(product, { emitEvent: false });
        // Sample listings show stock pictures, which are not uploads to send back.
        this.images.set((product.images ?? []).filter((image) => image.startsWith('data:')));
        // The first tier is the unit price at the minimum order.
        this.breaks.set((product.tiers ?? []).slice(1));
      }
      this.loadedKey = key;
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  private async loadSuppliers(): Promise<void> {
    try {
      const all: { id: string; name: string }[] = [];
      let cursor: string | undefined;
      do {
        const page = await this.trade.suppliers({ limit: 200, cursor });
        all.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      this.suppliers.set(all.sort((a, b) => a.name.localeCompare(b.name)));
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

  protected escape(): void {
    if (this.modal()) this.cancelled.emit();
  }

  protected addBreak(): void {
    this.setBreaks([...this.breaks(), { minQty: null, unitPrice: null }]);
  }

  /** 4% off at five times the minimum order, 9% off at twenty times. */
  protected suggestBreaks(): void {
    const { price, moq } = this.form.getRawValue();
    if (!price || !moq) return;
    const off = (factor: number) => Math.round(price * factor * 100) / 100;
    this.setBreaks([
      { minQty: moq * 5, unitPrice: off(0.96) },
      { minQty: moq * 20, unitPrice: off(0.91) },
    ]);
  }

  protected editBreak(index: number, key: keyof Break, value: string): void {
    const number = value === '' ? null : Number(value);
    this.setBreaks(this.breaks().map((row, i) => (i === index ? { ...row, [key]: number } : row)));
  }

  protected removeBreak(index: number): void {
    this.setBreaks(this.breaks().filter((_, i) => i !== index));
  }

  private setBreaks(rows: Break[]): void {
    this.breaks.set(rows);
    this.clearError('priceBreaks');
    void this.saveDraft();
  }

  private clearError(field: Field): void {
    this.errors.update((all) => ({ ...all, [field]: undefined }));
  }

  private filledBreaks(): Break[] {
    return this.breaks().filter((row) => row.minQty !== null || row.unitPrice !== null);
  }

  private breaksProblem(): string {
    let minQty = Number(this.form.controls.moq.value);
    let unitPrice = Number(this.form.controls.price.value);
    for (const row of this.filledBreaks()) {
      if (!Number.isInteger(row.minQty) || Number(row.minQty) <= minQty)
        return $localize`Each quantity must be higher than the one before it and the MOQ.`;
      if (!row.unitPrice || row.unitPrice < 0.01 || row.unitPrice >= unitPrice)
        return $localize`Each bulk price must be lower than the one before it.`;
      minQty = Number(row.minQty);
      unitPrice = row.unitPrice;
    }
    return '';
  }

  protected async addPhoto(): Promise<void> {
    this.failure.set('');
    try {
      await this.addImages(await this.camera.takePhotos());
    } catch {
      this.failure.set(
        $localize`No photo was added. Allow camera access in the device settings and try again.`,
      );
    }
  }

  protected dropped(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    void this.addImages([...(event.dataTransfer?.files ?? [])]);
  }

  private async addImages(files: Blob[]): Promise<void> {
    if (!files.length) return;
    const problems: string[] = [];
    for (const file of files) {
      if (this.images().length >= MAX_IMAGES) {
        problems.push($localize`You can add up to 6 images.`);
        break;
      }
      try {
        const image = await this.camera.resize(file);
        this.images.update((all) => [...all, image]);
      } catch {
        problems.push($localize`A file could not be read as an image.`);
      }
    }
    this.errors.update((all) => ({ ...all, images: problems[0] }));
    await this.saveDraft();
  }

  protected removeImage(index: number): void {
    this.images.update((all) => all.filter((_, i) => i !== index));
    this.clearError('images');
    void this.saveDraft();
  }

  protected makeMain(index: number): void {
    this.images.update((all) => [all[index], ...all.filter((_, i) => i !== index)]);
    void this.saveDraft();
  }

  async save(): Promise<void> {
    if (this.busy() || !this.check(STEPS.flat())) return this.showFirstError();
    this.busy.set(true);
    this.failure.set('');
    try {
      const { supplierId, ...value } = this.form.getRawValue();
      const input: ProductInput = {
        ...value,
        ...(this.picksSupplier() ? { supplierId } : {}),
        price: Number(value.price),
        moq: Number(value.moq),
        leadTimeDays: Number(value.leadTimeDays),
        photo: this.images()[0] ?? null,
        images: this.images(),
        priceBreaks: this.filledBreaks().map((row) => ({
          minQty: Number(row.minQty),
          unitPrice: Number(row.unitPrice),
        })),
      };
      const product = await this.products.save(input, this.id() ?? null);
      await this.drafts.remove(this.draftKey());
      this.loadedKey = null;
      this.form.reset(undefined, { emitEvent: false });
      this.images.set([]);
      this.breaks.set([]);
      this.step.set(1);
      const toast = await this.toasts.create({ message: $localize`Saved.`, duration: 2000 });
      await toast.present();
      if (this.modal()) this.saved.emit(product);
      else await this.nav.navigateRoot(['/catalog', product.id]);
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
      if (field === 'images') continue;
      if (field === 'priceBreaks') {
        const problem = this.breaksProblem();
        if (problem) errors[field] = problem;
      } else if (field === 'supplierId') {
        if (this.picksSupplier() && !this.form.controls.supplierId.value)
          errors[field] = messages[field];
      } else if (this.form.controls[field].invalid) errors[field] = messages[field];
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
    const value = this.form.getRawValue();
    const draft: Draft = {
      ...value,
      price: value.price as number,
      moq: value.moq as number,
      leadTimeDays: value.leadTimeDays as number,
      images: this.images(),
      priceBreaks: this.breaks(),
      step: this.step(),
    };
    await this.drafts.set(this.draftKey(), draft);
  }
}

const messages: Record<Control, string> = {
  supplierId: $localize`Choose a manufacturer.`,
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
