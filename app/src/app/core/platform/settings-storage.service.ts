import { Injectable } from '@angular/core';

/** Small, non-secret settings. Capacitor Preferences uses localStorage on the web. */
@Injectable({ providedIn: 'root' })
export class SettingsStorage {
  async get<T>(key: string): Promise<T | null> {
    const { Preferences } = await import('@capacitor/preferences');
    const { value } = await Preferences.get({ key });
    if (value === null) return null;
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown): Promise<void> {
    const { Preferences } = await import('@capacitor/preferences');
    await Preferences.set({ key, value: JSON.stringify(value) });
  }
}
