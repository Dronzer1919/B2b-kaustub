import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, firstValueFrom, map, throwError } from 'rxjs';
import { submitApplication } from '../api/fn/applications/submit-application';
import { signIn } from '../api/fn/session/sign-in';
import { register } from '../api/fn/session/register';
import { ApplicationInput, Credentials, Registration, Session } from '../api/models';
import { toAppError } from '../http/app-error';

const KEY = 'session';

/**
 * The token is kept in sessionStorage, so it ends with the browser tab or app process.
 * Uses HttpBackend because the interceptor depends on this store.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly session = signal<Session | null>(restore());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);

  signIn(body: Credentials): Promise<void> {
    return this.start(signIn(this.http, '', { body }));
  }

  register(body: Registration): Promise<void> {
    return this.start(register(this.http, '', { body }));
  }

  /** Registers a manufacturer and signs them in. */
  applyAsManufacturer(body: ApplicationInput): Promise<void> {
    return this.start(submitApplication(this.http, '', { body }));
  }

  /** Takes over a session whose user changed, such as after adding a company. */
  update(session: Session): void {
    sessionStorage.setItem(KEY, JSON.stringify(session));
    this.session.set(session);
  }

  private async start(request: Observable<{ body: Session }>): Promise<void> {
    const session = await firstValueFrom(
      request.pipe(
        map((response) => response.body),
        catchError((error) => throwError(() => toAppError(error))),
      ),
    );
    this.update(session);
  }

  signOut(): void {
    sessionStorage.removeItem(KEY);
    this.session.set(null);
  }
}

function restore(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Session | null;
  } catch {
    return null;
  }
}
