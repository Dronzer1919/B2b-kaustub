import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';

const MAX_SIDE = 1024;

@Injectable({ providedIn: 'root' })
export class CameraService {
  private readonly document = inject(DOCUMENT);

  /** Returns a resized image as a data URL, or null if the user picked nothing. */
  async takePhoto(): Promise<string | null> {
    const blob = Capacitor.isNativePlatform() ? await this.native() : await this.pickFile();
    return blob ? this.resize(blob) : null;
  }

  private async native(): Promise<Blob | null> {
    const { Camera } = await import('@capacitor/camera');
    const photo = await Camera.takePhoto({ quality: 80 });
    return photo.webPath ? (await fetch(photo.webPath)).blob() : null;
  }

  private pickFile(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const input = this.document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.hidden = true;
      input.dataset['testid'] = 'photo-input';
      const done = (file: Blob | null) => {
        input.remove();
        resolve(file);
      };
      input.addEventListener('change', () => done(input.files?.[0] ?? null));
      input.addEventListener('cancel', () => done(null));
      this.document.body.append(input);
      input.click();
    });
  }

  private async resize(blob: Blob): Promise<string> {
    const image = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const canvas = this.document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return canvas.toDataURL('image/webp', 0.8);
  }
}
