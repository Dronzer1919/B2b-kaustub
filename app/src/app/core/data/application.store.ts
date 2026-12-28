import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { approveApplication } from '../api/fn/applications/approve-application';
import { getOwnApplication } from '../api/fn/applications/get-own-application';
import { getRegistrationFee } from '../api/fn/applications/get-registration-fee';
import { listApplications } from '../api/fn/applications/list-applications';
import { submitOnboarding } from '../api/fn/applications/submit-onboarding';
import {
  Application,
  ApplicationInput,
  ApplicationState,
  OnboardingInput,
  RegistrationFee,
  Session,
} from '../api/models';

export type { Application, ApplicationInput, OnboardingInput, RegistrationFee };

/** Manufacturer registrations. Submitting one signs in, so SessionStore does that. */
@Injectable({ providedIn: 'root' })
export class ApplicationStore {
  private readonly http = inject(HttpClient);

  fee(): Promise<RegistrationFee> {
    return firstValueFrom(getRegistrationFee(this.http, '').pipe(map((r) => r.body)));
  }

  own(): Promise<ApplicationState> {
    return firstValueFrom(getOwnApplication(this.http, '').pipe(map((r) => r.body)));
  }

  pending(): Promise<Application[]> {
    return firstValueFrom(listApplications(this.http, '').pipe(map((r) => r.body)));
  }

  /** For a signed-in manufacturer without a company. */
  onboard(body: OnboardingInput): Promise<Session> {
    return firstValueFrom(submitOnboarding(this.http, '', { body }).pipe(map((r) => r.body)));
  }

  async approve(id: string): Promise<void> {
    await firstValueFrom(approveApplication(this.http, '', { id }));
  }
}
