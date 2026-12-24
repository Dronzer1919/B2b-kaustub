import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '../api/models';

export type AppErrorKind =
  'offline' | 'unauthorized' | 'forbidden' | 'notFound' | 'validation' | 'server';

export class AppError extends Error {
  constructor(
    readonly kind: AppErrorKind,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

const kinds: Record<number, AppErrorKind> = {
  0: 'offline',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'notFound',
  422: 'validation',
};

const fallback: Record<AppErrorKind, string> = {
  offline: $localize`You are offline. Check your connection.`,
  unauthorized: $localize`Sign in to continue.`,
  forbidden: $localize`You do not have permission to do this.`,
  notFound: $localize`This item no longer exists.`,
  validation: $localize`Check the highlighted fields.`,
  server: $localize`Something went wrong. Try again.`,
};

export function toAppError(response: HttpErrorResponse): AppError {
  const kind = kinds[response.status] ?? 'server';
  const body = response.error as Partial<ApiError> | null;
  return new AppError(
    kind,
    body?.message ?? fallback[kind],
    (body?.fields as Record<string, string> | undefined) ?? {},
  );
}

export function asAppError(error: unknown): AppError {
  return error instanceof AppError ? error : new AppError('server', fallback.server);
}
