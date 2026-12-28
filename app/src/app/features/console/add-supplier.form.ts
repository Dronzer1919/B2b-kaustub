import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { DocumentStore } from '../../core/data/document.store';
import { Supplier, SupplierInput, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { DESTINATIONS } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';
import { TagInput } from '../../shared/ui/wizard/tag-input';
import { Draft, UploadPanel, draftProblem } from '../../shared/ui/wizard/upload-panel';
import { DocumentsPanel } from './documents.panel';

@Component({
  selector: 'app-add-supplier-form',
  imports: [TagInput, UploadPanel, DocumentsPanel],
  host: { '(document:keydown.escape)': 'cancelled.emit()' },
  styleUrls: [
    '../../shared/ui/wizard/frame.css',
    '../../shared/ui/wizard/fields.css',
    '../../shared/ui/wizard/modal.css',
  ],
  template: `
    <div class="wz-overlay" role="dialog" aria-modal="true" aria-label="Manufacturer form">
      @if (!supplierId() || current()) {
        <form
          #form
          class="wz"
          (submit)="$event.preventDefault(); submit(form)"
          (input)="typed($event)"
          novalidate
        >
          <header class="wz-head">
            <span class="wz-icon" aria-hidden="true">＋</span>
            <div>
              @if (supplierId()) {
                <h2 i18n>Edit manufacturer</h2>
                <p i18n>Changes show to buyers as soon as you save.</p>
              } @else {
                <h2 i18n>Add manufacturer</h2>
                <p i18n>It is listed at once. Verify it from the Manufacturers tab.</p>
              }
            </div>
            <button type="button" class="wz-close" aria-label="Close" (click)="cancelled.emit()">
              ✕
            </button>
          </header>
          <ol class="wz-steps" aria-label="Steps">
            @for (step of steps; track step.label; let i = $index) {
              <li [class.done]="i === 0" [attr.aria-current]="i < 2 ? 'step' : null">
                <span class="wz-dot" aria-hidden="true">{{ i + 1 }}</span>
                <div>
                  <strong>{{ step.label }}</strong>
                  <small>{{ step.hint }}</small>
                </div>
              </li>
            }
          </ol>
          <div class="wz-body wz-scroll">
            <div class="split">
              <div class="wz-panel side">
                <app-upload-panel [(files)]="files" [(error)]="fileError" />
                @if (supplierId(); as id) {
                  <app-documents-panel [supplierId]="id" [canUpload]="false" />
                }
              </div>
              <div class="wz-panel">
                <div class="wz-pair">
                  @for (f of fields; track f.name) {
                    <label
                      class="field"
                      [class.wide]="f.name === 'name'"
                      [class.bad]="errors()[f.name]"
                    >
                      <span>{{ f.label }} <span class="req" aria-hidden="true">*</span></span>
                      <input
                        [name]="f.name"
                        [type]="f.type"
                        [attr.min]="f.type === 'number' ? 0 : null"
                        [value]="current()?.[f.name] ?? ''"
                      />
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
                      <option value="grocery" [selected]="current()?.category === 'grocery'" i18n>
                        Grocery
                      </option>
                    </select>
                  </label>
                  <label class="field">
                    <span i18n>Employees</span>
                    <select name="employees">
                      @for (size of sizes; track size) {
                        <option [selected]="size === (current()?.employees ?? '11-50')">
                          {{ size }}
                        </option>
                      }
                    </select>
                  </label>
                </div>
                <div>
                  <span class="label" i18n>Ships to</span>
                  <span class="req" aria-hidden="true">*</span>
                  <div class="choices">
                    @for (d of destinations; track d) {
                      <label class="choice">
                        <input
                          type="checkbox"
                          name="shipsTo"
                          [value]="d"
                          [checked]="current()?.shipsTo?.includes(d)"
                        />
                        {{ d }}
                      </label>
                    }
                  </div>
                  @if (errors()['shipsTo']) {
                    <span class="error">{{ errors()['shipsTo'] }}</span>
                  }
                </div>
                <div class="field">
                  <span i18n>Capabilities</span>
                  <app-tag-input
                    name="capabilities"
                    label="Capabilities"
                    [initial]="current()?.capabilities ?? []"
                  />
                </div>
                <div class="field">
                  <span i18n>Certifications</span>
                  <app-tag-input
                    name="certifications"
                    label="Certifications"
                    [initial]="current()?.certifications ?? []"
                  />
                </div>
                <label class="field" [class.bad]="errors()['about']">
                  <span>
                    <ng-container i18n>About</ng-container>
                    <span class="req" aria-hidden="true">*</span>
                  </span>
                  <textarea
                    name="about"
                    rows="4"
                    maxlength="500"
                    [value]="current()?.about ?? ''"
                  ></textarea>
                  <span class="count" aria-hidden="true">{{ aboutLength() }}/500</span>
                  @if (errors()['about']) {
                    <span class="error">{{ errors()['about'] }}</span>
                  }
                </label>
              </div>
            </div>
            @if (failure()) {
              <p role="alert" class="error">{{ failure() }}</p>
            }
          </div>
          <footer class="wz-foot">
            <button type="button" class="wz-btn" (click)="cancelled.emit()" i18n>Cancel</button>
            <button type="submit" class="wz-btn primary" [disabled]="busy()">
              {{ supplierId() ? saveLabel : addLabel }}
            </button>
          </footer>
        </form>
      } @else {
        <div class="wz">
          <div class="wz-head">
            <p role="status">{{ failure() || loadingLabel }}</p>
            <button type="button" class="wz-close" aria-label="Close" (click)="cancelled.emit()">
              ✕
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class AddSupplierForm implements OnInit {
  private readonly trade = inject(TradeStore);
  private readonly documents = inject(DocumentStore);
  private readonly notifier = inject(Notifier);

  protected readonly files = signal<Draft[]>([]);
  protected readonly fileError = signal('');
  protected readonly loadingLabel = $localize`Loading…`;
  protected readonly steps = [
    { label: $localize`Documents`, hint: $localize`Upload your files` },
    { label: $localize`Details`, hint: $localize`Company information` },
    { label: $localize`Save`, hint: $localize`Publish the changes` },
  ];

  /** Set to edit that manufacturer instead of adding one. */
  readonly supplierId = input<string>();
  /** The new manufacturer, or null after an edit. */
  readonly saved = output<Supplier | null>();
  readonly cancelled = output<void>();

  protected readonly errors = signal<Record<string, string>>({});
  protected readonly failure = signal('');
  protected readonly busy = signal(false);
  protected readonly destinations = DESTINATIONS;
  protected readonly fields: {
    name: 'name' | 'country' | 'city' | 'years' | 'factorySize';
    label: string;
    type: string;
  }[] = [
    { name: 'name', label: $localize`Manufacturer name`, type: 'text' },
    { name: 'country', label: $localize`Country`, type: 'text' },
    { name: 'city', label: $localize`City`, type: 'text' },
    { name: 'years', label: $localize`Years trading`, type: 'number' },
    { name: 'factorySize', label: $localize`Floor space (m²)`, type: 'number' },
  ];

  protected readonly aboutLength = signal(0);
  protected readonly current = signal<SupplierInput | null>(null);
  protected readonly sizes = ['1-10', '11-50', '51-200', '201-500', '500+'];
  protected readonly addLabel = $localize`Save manufacturer`;
  protected readonly saveLabel = $localize`Save changes`;

  async ngOnInit(): Promise<void> {
    const id = this.supplierId();
    if (!id) return;
    try {
      const details = await this.trade.supplierDetails(id);
      this.aboutLength.set(details.about.length);
      this.current.set(details);
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  protected typed(event: Event): void {
    const { name, value } = event.target as HTMLInputElement;
    if (name === 'about') this.aboutLength.set(value.length);
    if (this.errors()[name])
      this.errors.update((all) =>
        Object.fromEntries(Object.entries(all).filter(([key]) => key !== name)),
      );
  }

  protected async submit(form: HTMLFormElement): Promise<void> {
    if (this.busy()) return;
    this.fileError.set(draftProblem(this.files()));
    if (this.fileError()) return;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    const list = (name: string) =>
      value(name)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    // An empty box is sent as -1, which the server rejects with a field message.
    const count = (name: string) => (value(name) ? Number(value(name)) : -1);
    this.busy.set(true);
    this.errors.set({});
    this.failure.set('');
    try {
      const input: SupplierInput = {
        name: value('name'),
        category: value('category') as SupplierInput['category'],
        country: value('country'),
        city: value('city'),
        about: value('about'),
        employees: value('employees'),
        years: count('years'),
        factorySize: count('factorySize'),
        capabilities: list('capabilities'),
        certifications: list('certifications'),
        shipsTo: data.getAll('shipsTo').map(String),
      };
      const id = this.supplierId();
      if (id) {
        await this.trade.updateSupplier(id, input);
        await this.upload(id);
        this.saved.emit(null);
      } else {
        const supplier = await this.trade.addSupplier(input);
        await this.upload(supplier.id);
        this.saved.emit(supplier);
      }
    } catch (error) {
      const appError = asAppError(error);
      this.errors.set(appError.fields as Record<string, string>);
      this.failure.set(appError.message);
    } finally {
      this.busy.set(false);
    }
  }

  /** The manufacturer is already saved, so a refused file is only reported. */
  private async upload(id: string): Promise<void> {
    for (const { name, content } of this.files()) {
      try {
        await this.documents.upload(id, { name: name.trim(), content });
      } catch (error) {
        await this.notifier.show(`${name}: ${asAppError(error).message}`);
      }
    }
  }
}
