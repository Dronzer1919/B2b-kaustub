import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';
import { apiInterceptor } from '../app/core/http/api.interceptor';

export const testProviders = [
  provideHttpClient(withInterceptors([apiInterceptor])),
  provideRouter([]),
  provideIonicAngular(),
];
