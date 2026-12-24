import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { SettingsStorage } from '../platform/settings-storage.service';

export type ThemeChoice = 'system' | 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeStore {
  private readonly storage = inject(SettingsStorage);
  private readonly document = inject(DOCUMENT);
  private readonly prefersDark = this.document.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)',
  );
  readonly choice = signal<ThemeChoice>('system');

  async init(): Promise<void> {
    this.prefersDark?.addEventListener('change', () => this.apply());
    this.apply();
    this.choice.set((await this.storage.get<ThemeChoice>('theme')) ?? 'system');
    this.apply();
  }

  async set(choice: ThemeChoice): Promise<void> {
    this.choice.set(choice);
    this.apply();
    await this.storage.set('theme', choice);
  }

  private apply(): void {
    const choice = this.choice();
    const dark = choice === 'dark' || (choice === 'system' && !!this.prefersDark?.matches);
    this.document.documentElement.classList.toggle('ion-palette-dark', dark);
  }
}
