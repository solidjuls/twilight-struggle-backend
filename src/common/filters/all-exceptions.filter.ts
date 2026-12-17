import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { logError } from '../utils/error-logger';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const endpoint = `${request.method} ${request.originalUrl}`;

    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    if (status !== HttpStatus.UNAUTHORIZED) {
      logError(exception, endpoint);
    }

    const message = exception instanceof HttpException
      ? exception.message
      : 'Internal Server Error';

    response.status(status).json({ error: message });
  }
}
