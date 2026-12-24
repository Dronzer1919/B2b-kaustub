import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NetworkService {
  readonly online = signal(true);

  constructor() {
    void this.watch();
  }

  private async watch(): Promise<void> {
    const { Network } = await import('@capacitor/network');
    await Network.addListener('networkStatusChange', (status) => this.online.set(status.connected));
    this.online.set((await Network.getStatus()).connected);
  }
}
