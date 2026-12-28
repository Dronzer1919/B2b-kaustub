import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { DocumentStore, SupplierDocument } from '../../core/data/document.store';
import { asAppError } from '../../core/http/app-error';

const MAX_BYTES = 5 * 1024 * 1024;

const asDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

@Component({
  selector: 'app-documents-panel',
  imports: [DatePipe, DecimalPipe],
  styles: `
    ul {
      list-style: none;
      margin: var(--app-space-3) 0 0;
      padding: 0;
    }
    li {
      padding: var(--app-space-3) 0;
      border-top: 1px solid var(--ion-color-step-150, #ddd);
      overflow-wrap: anywhere;
    }
  `,
  template: `
    @if (canUpload()) {
      <label class="field">
        <span i18n>Upload a document (PDF, PNG or JPEG, up to 5 MB)</span>
        <input
          #picker
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          [disabled]="busy()"
          (change)="upload(picker)"
        />
      </label>
    }
    @if (busy()) {
      <p class="muted" role="status" i18n>Uploading…</p>
    }
    @if (failure()) {
      <p role="alert">{{ failure() }}</p>
    }
    @if (documents(); as list) {
      <ul>
        @for (d of list; track d.id) {
          <li class="row spread">
            <div>
              {{ d.name }}
              <div class="muted">
                {{ d.size / 1024 | number: '1.0-0' }} KB · {{ d.uploadedAt | date: 'mediumDate' }}
              </div>
            </div>
            <div class="row">
              <button type="button" class="btn ghost small" (click)="download(d)" i18n>
                Download
              </button>
              <button type="button" class="btn ghost small" (click)="remove(d)" i18n>Delete</button>
            </div>
          </li>
        } @empty {
          <li class="muted" i18n>No documents yet.</li>
        }
      </ul>
    }
  `,
})
export class DocumentsPanel implements OnInit {
  private readonly store = inject(DocumentStore);

  readonly supplierId = input.required<string>();
  /** Off where another control adds the files. */
  readonly canUpload = input(true);

  protected readonly documents = signal<SupplierDocument[] | null>(null);
  protected readonly failure = signal('');
  protected readonly busy = signal(false);

  ngOnInit(): void {
    void this.attempt(async () => this.documents.set(await this.store.list(this.supplierId())));
  }

  protected async upload(picker: HTMLInputElement): Promise<void> {
    const file = picker.files?.[0];
    if (!file) return;
    // Cleared so the same file can be picked again after a failure.
    picker.value = '';
    if (file.size > MAX_BYTES) {
      this.failure.set($localize`The file is larger than 5 MB.`);
      return;
    }
    this.busy.set(true);
    await this.attempt(async () => {
      const saved = await this.store.upload(this.supplierId(), {
        name: file.name,
        content: await asDataUrl(file),
      });
      this.documents.update((all) => [saved, ...(all ?? [])]);
    });
    this.busy.set(false);
  }

  protected download(document: SupplierDocument): Promise<void> {
    return this.attempt(async () => {
      const { name, content } = await this.store.content(this.supplierId(), document.id);
      const link = window.document.createElement('a');
      link.href = content;
      // A registration names documents without an extension.
      const type = /^data:[a-z]+\/([a-z]+)/.exec(content)?.[1] ?? '';
      link.download = /\.(pdf|png|jpe?g)$/i.test(name) ? name : `${name}.${type}`;
      link.click();
    });
  }

  protected async remove(document: SupplierDocument): Promise<void> {
    if (!window.confirm($localize`Delete ${document.name}?`)) return;
    await this.attempt(async () => {
      await this.store.delete(this.supplierId(), document.id);
      this.documents.update((all) => all?.filter((d) => d.id !== document.id) ?? null);
    });
  }

  private async attempt(work: () => Promise<unknown>): Promise<void> {
    this.failure.set('');
    try {
      await work();
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }
}
