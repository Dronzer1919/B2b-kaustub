import { Injectable, inject } from '@angular/core';
import { ToastController } from '@ionic/angular';

@Injectable({ providedIn: 'root' })
export class Notifier {
  private readonly toasts = inject(ToastController);

  async show(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2200, position: 'top' });
    await toast.present();
  }
}
