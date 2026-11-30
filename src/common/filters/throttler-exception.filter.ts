import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Response, Request } from 'express';

@Catch(ThrottlerException)
export class ThrottlerExceptionFilter implements ExceptionFilter {
  catch(exception: ThrottlerException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const user = (request as any).user;
    const ip = request.ip || request.headers['x-forwarded-for'] || 'unknown';

    console.error(
      `[BOT_THROTTLED] ip=${ip} ` +
      `method=${request.method} path=${request.path} ` +
      `caller_id=${user?.id ?? 'anonymous'} ` +
      `caller_email=${user?.mail ?? 'anonymous'} ` +
      `caller_role=${user?.role ?? 'none'} ` +
      `— rate limit exceeded`,
    );

    response.status(HttpStatus.TOO_MANY_REQUESTS).json({
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      message: 'Too many requests. Please try again later.',
    });
  }
}
