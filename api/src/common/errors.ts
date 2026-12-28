import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';

/** Every error leaves in the ApiError shape of the contract. */
export class ApiException extends HttpException {
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(fields ? { code, message, fields } : { code, message }, status);
  }
}

export const invalid = (message: string, fields?: Record<string, string>) =>
  new ApiException(422, 'invalid', message, fields);
export const forbidden = (message: string) => new ApiException(403, 'forbidden', message);
export const notFound = (message: string) => new ApiException(404, 'not_found', message);

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse();
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : Number((error as { statusCode?: number })?.statusCode) || 500;
    if (status >= 500) this.logger.error(error instanceof Error ? error.stack : String(error));
    const body =
      error instanceof ApiException
        ? error.getResponse()
        : {
            code: status === 429 ? 'too_many_requests' : status === 404 ? 'not_found' : 'error',
            message:
              status === 429
                ? 'Too many attempts. Try again shortly.'
                : status >= 500
                  ? 'The server failed.'
                  : status === 404
                    ? 'Unknown endpoint.'
                    : 'The request could not be read.',
          };
    reply.status(status).send(body);
  }
}
