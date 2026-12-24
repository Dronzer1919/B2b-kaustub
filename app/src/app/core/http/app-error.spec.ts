import { HttpErrorResponse } from '@angular/common/http';
import { toAppError } from './app-error';

describe('toAppError', () => {
  const make = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

  it('maps each status to a kind', () => {
    expect(toAppError(make(0)).kind).toBe('offline');
    expect(toAppError(make(401)).kind).toBe('unauthorized');
    expect(toAppError(make(403)).kind).toBe('forbidden');
    expect(toAppError(make(404)).kind).toBe('notFound');
    expect(toAppError(make(422)).kind).toBe('validation');
    expect(toAppError(make(500)).kind).toBe('server');
  });

  it('keeps the message and field errors from the body', () => {
    const error = toAppError(
      make(422, { code: 'invalid', message: 'Check', fields: { name: 'Taken' } }),
    );
    expect(error.message).toBe('Check');
    expect(error.fields).toEqual({ name: 'Taken' });
  });
});
