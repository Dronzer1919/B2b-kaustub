import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, map, throwError } from 'rxjs';
import { signIn } from '../api/fn/session/sign-in';
import { Credentials, Session } from '../api/models';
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

  async signIn(body: Credentials): Promise<void> {
    const session = await firstValueFrom(
      signIn(this.http, '', { body }).pipe(
        map((response) => response.body),
        catchError((error) => throwError(() => toAppError(error))),
      ),
    );
    sessionStorage.setItem(KEY, JSON.stringify(session));
    this.session.set(session);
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
