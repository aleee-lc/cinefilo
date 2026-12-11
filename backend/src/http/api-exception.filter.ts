import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const details = exception instanceof HttpException ? exception.getResponse() : null;
    const message = typeof details === 'object' && details !== null && 'message' in details
      ? (details as { message: unknown }).message
      : 'Ocurrió un error interno.';
    const code = statusCodeName(status);

    response.status(status).json({
      error: {
        code,
        message: typeof message === 'string'
          ? message
          : Array.isArray(message)
            ? message.join(' ')
            : 'Ocurrió un error interno.',
      },
    });
  }
}

function statusCodeName(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST: return 'bad_request';
    case HttpStatus.NOT_FOUND: return 'not_found';
    case HttpStatus.SERVICE_UNAVAILABLE: return 'service_unavailable';
    default: return status >= 500 ? 'internal_server_error' : 'request_failed';
  }
}
