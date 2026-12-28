import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

/** Values typed as removable tags. Its form sees one comma-separated field. */
@Component({
  selector: 'app-tag-input',
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      padding: 6px 8px;
      border: 1px solid var(--app-border);
      border-radius: 10px;
      font-weight: 400;
    }
    :host:focus-within {
      border-color: var(--wz, #5b3df5);
    }
    .tag {
      display: inline-flex;
      gap: 4px;
      align-items: center;
      padding: 3px 6px 3px 10px;
      border-radius: 8px;
      background: var(--wz-soft, #eee);
    }
    button {
      padding: 0 4px;
      border: 0;
      background: none;
      color: inherit;
      cursor: pointer;
    }
    input.entry {
      flex: 1;
      width: auto;
      min-width: 120px;
      padding: 0;
      min-height: 30px;
      border: 0;
      outline: none;
      background: none;
      color: inherit;
      font: inherit;
    }
  `,
  template: `
    @for (tag of tags(); track tag) {
      <span class="tag">
        {{ tag }}
        <button type="button" [attr.aria-label]="removeLabel + ' ' + tag" (click)="remove(tag)">
          ✕
        </button>
      </span>
    }
    <input
      #entry
      class="entry"
      [attr.aria-label]="label()"
      [placeholder]="hint"
      (keydown)="key($event, entry)"
      (blur)="add(entry)"
    />
    <input #value type="hidden" [name]="name()" />
  `,
})
export class TagInput implements AfterViewInit {
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  /** The tags to start with. */
  readonly initial = input<string[]>([]);

  private readonly value = viewChild.required<ElementRef<HTMLInputElement>>('value');
  protected readonly tags = signal<string[]>([]);
  protected readonly hint = $localize`Type and press Enter`;
  protected readonly removeLabel = $localize`Remove`;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // A form reset does not reach signals by itself.
    queueMicrotask(() => host.closest('form')?.addEventListener('reset', () => this.set([])));
  }

  ngAfterViewInit(): void {
    this.set(this.initial());
  }

  protected key(event: KeyboardEvent, entry: HTMLInputElement): void {
    if (event.key === 'Enter' || event.key === ',') {
      // Enter adds the tag instead of submitting the form.
      event.preventDefault();
      this.add(entry);
    } else if (event.key === 'Backspace' && !entry.value) {
      this.set(this.tags().slice(0, -1));
    }
  }

  protected add(entry: HTMLInputElement): void {
    const added = entry.value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    entry.value = '';
    if (added.length) this.set([...new Set([...this.tags(), ...added])]);
  }

  protected remove(tag: string): void {
    this.set(this.tags().filter((t) => t !== tag));
  }

  private set(tags: string[]): void {
    this.tags.set(tags);
    // Written at once, so a submit in the same click already reads it.
    this.value().nativeElement.value = tags.join(',');
  }
}
