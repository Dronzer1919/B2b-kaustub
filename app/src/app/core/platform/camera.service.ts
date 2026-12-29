import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';

const MAX_SIDE = 1024;

@Injectable({ providedIn: 'root' })
export class CameraService {
  private readonly document = inject(DOCUMENT);

  /** One camera shot on a device, any number of files in a browser. Empty if nothing was picked. */
  async takePhotos(): Promise<Blob[]> {
    if (!Capacitor.isNativePlatform()) return this.pickFiles();
    const photo = await this.native();
    return photo ? [photo] : [];
  }

  private async native(): Promise<Blob | null> {
    const { Camera } = await import('@capacitor/camera');
    const photo = await Camera.takePhoto({ quality: 80 });
    return photo.webPath ? (await fetch(photo.webPath)).blob() : null;
  }

  private pickFiles(): Promise<Blob[]> {
    return new Promise((resolve) => {
      const input = this.document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.hidden = true;
      input.dataset['testid'] = 'photo-input';
      const done = (files: Blob[]) => {
        input.remove();
        resolve(files);
      };
      input.addEventListener('change', () => done([...(input.files ?? [])]));
      input.addEventListener('cancel', () => done([]));
      this.document.body.append(input);
      input.click();
    });
  }

  /** A smaller copy as a data URL. */
  async resize(blob: Blob): Promise<string> {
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
