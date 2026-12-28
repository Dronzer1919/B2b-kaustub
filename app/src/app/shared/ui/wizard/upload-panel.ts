import { Component, model, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkCircle, cloudUploadOutline, shieldCheckmarkOutline } from 'ionicons/icons';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 5;
const TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPG',
};

/** A chosen file, not yet sent. */
export interface Draft {
  key: number;
  name: string;
  fileName: string;
  type: string;
  size: number;
  /** How much of the file has been read, 0 to 100. */
  progress: number;
  content: string;
}

/** Why these files cannot be sent yet, or an empty string. */
export function draftProblem(files: Draft[]): string {
  if (files.some((f) => !f.name.trim())) return $localize`Every document needs a name.`;
  if (files.some((f) => !f.content)) return $localize`Wait until the files are ready.`;
  return '';
}

const asDataUrl = (file: File, progress: (percent: number) => void) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (e) => progress(Math.round((e.loaded / (e.total || 1)) * 99));
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Drop zone and list of the chosen files. */
@Component({
  selector: 'app-upload-panel',
  imports: [IonIcon],
  styleUrls: ['./upload.css', './upload-panel.css'],
  template: `
    <label
      class="drop"
      [class.over]="dragging()"
      (dragover)="$event.preventDefault(); dragging.set(true)"
      (dragleave)="dragging.set(false)"
      (drop)="dropped($event)"
    >
      <ion-icon name="cloud-upload-outline" />
      <strong i18n>Drag & drop files here</strong>
      <span i18n>or <b>browse files</b></span>
      <small i18n>PDF, PNG or JPEG · up to 5 files, 5 MB together</small>
      <input
        #picker
        type="file"
        class="sr-only"
        multiple
        accept="application/pdf,image/png,image/jpeg"
        (change)="picked(picker)"
      />
    </label>
    <div class="head">
      <strong i18n>Selected files ({{ files().length }})</strong>
      <button type="button" class="more" (click)="picker.click()" i18n>+ Add more files</button>
    </div>
    @for (f of files(); track f.key) {
      <div class="file">
        <span class="badge" [class.pdf]="f.type === 'PDF'">{{ f.type }}</span>
        <div>
          <input
            aria-label="Document name"
            maxlength="120"
            [value]="f.name"
            (input)="rename(f.key, $any($event.target).value)"
          />
          <div class="meta">{{ f.fileName }} · {{ kb(f.size) }} KB</div>
          @if (f.progress < 100) {
            <progress max="100" [value]="f.progress"></progress>
          }
        </div>
        <div class="state">
          @if (f.progress === 100) {
            <span class="ready">100%</span>
            <ion-icon class="ready" name="checkmark-circle" />
          } @else {
            <span>{{ f.progress }}%</span>
          }
          <button type="button" class="remove" aria-label="Remove file" (click)="remove(f.key)">
            ✕
          </button>
        </div>
      </div>
    } @empty {
      <span class="meta" i18n>Nothing yet. A business licence is a good start.</span>
    }
    @if (error()) {
      <span class="error" role="alert">{{ error() }}</span>
    }
    <div class="secure">
      <ion-icon name="shield-checkmark-outline" />
      <span i18n>Your files are private. Only the manufacturer and administrators see them.</span>
    </div>
  `,
})
export class UploadPanel {
  readonly files = model<Draft[]>([]);
  readonly error = model('');

  protected readonly dragging = signal(false);
  protected readonly kb = (bytes: number) => Math.max(1, Math.round(bytes / 1024));
  private keys = 0;

  constructor() {
    addIcons({ checkmarkCircle, cloudUploadOutline, shieldCheckmarkOutline });
  }

  protected picked(picker: HTMLInputElement): void {
    void this.add([...(picker.files ?? [])]);
    // Cleared so a removed file can be picked again.
    picker.value = '';
  }

  protected dropped(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    void this.add([...(event.dataTransfer?.files ?? [])]);
  }

  protected remove(key: number): void {
    this.files.update((all) => all.filter((f) => f.key !== key));
  }

  protected rename(key: number, name: string): void {
    this.patch(key, { name });
  }

  private patch(key: number, change: Partial<Draft>): void {
    this.files.update((all) => all.map((f) => (f.key === key ? { ...f, ...change } : f)));
  }

  private async add(picked: File[]): Promise<void> {
    this.error.set('');
    for (const file of picked) {
      const problem = !TYPES[file.type]
        ? $localize`${file.name}: choose a PDF, PNG or JPEG file.`
        : this.files().length >= MAX_FILES
          ? $localize`You can add up to 5 files.`
          : this.files().reduce((sum, f) => sum + f.size, file.size) > MAX_BYTES
            ? $localize`The files are larger than 5 MB together.`
            : '';
      if (problem) {
        this.error.set(problem);
        continue;
      }
      const key = ++this.keys;
      this.files.update((all) => [
        ...all,
        {
          key,
          name: file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          type: TYPES[file.type],
          size: file.size,
          progress: 0,
          content: '',
        },
      ]);
      try {
        const content = await asDataUrl(file, (progress) => this.patch(key, { progress }));
        this.patch(key, { content, progress: 100 });
      } catch {
        this.remove(key);
        this.error.set($localize`The file could not be read.`);
      }
    }
  }
}
