import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Platform } from '@ionic/angular';

@Injectable({ providedIn: 'root' })
export class AppShellService {
  private readonly platform = inject(Platform);

  async hideSplash(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  }

  /** Ionic closes overlays and navigates back first. This runs when neither applies. */
  exitOnBackFromRoot(canGoBack: () => boolean): void {
    if (!Capacitor.isNativePlatform()) return;
    this.platform.backButton.subscribeWithPriority(-1, async () => {
      if (canGoBack()) return;
      const { App } = await import('@capacitor/app');
      await App.exitApp();
    });
  }

  async version(): Promise<string> {
    if (!Capacitor.isNativePlatform()) return 'web';
    const { App } = await import('@capacitor/app');
    const info = await App.getInfo();
    return `${info.version} (${info.build})`;
  }
}
