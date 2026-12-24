import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

export type ShareOutcome = 'shared' | 'copied' | 'failed';

@Injectable({ providedIn: 'root' })
export class ShareService {
  async share(title: string, path: string): Promise<ShareOutcome> {
    const url = new URL(path, location.origin).href;
    try {
      if (Capacitor.isNativePlatform() || 'share' in navigator) {
        const { Share } = await import('@capacitor/share');
        await Share.share({ title, url });
        return 'shared';
      }
      await (navigator as Navigator).clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
}
