import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code = 'INTERNAL_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const obj = res as { message?: string | string[]; error?: string };
        message = obj.message ?? exception.message;
        code = obj.error ?? exception.name;
      }
    } else if (exception instanceof Error) {
      const pgCode = (exception as Error & { code?: string }).code;
      if (pgCode === '23505') {
        status = HttpStatus.CONFLICT;
        message = 'A record with this unique value already exists';
        code = 'CONFLICT';
      } else if (pgCode === '23503') {
        status = HttpStatus.BAD_REQUEST;
        message = 'Referenced record does not exist or is still in use';
        code = 'BAD_REQUEST';
      } else if (pgCode === '22P02') {
        status = HttpStatus.BAD_REQUEST;
        message = 'Invalid identifier or value syntax';
        code = 'BAD_REQUEST';
      } else {
        this.logger.error(
          `Unhandled error on ${request.method} ${request.url}: ${exception.message}`,
          exception.stack,
        );
      }
    }

    void reply.status(status).send({
      statusCode: status,
      code,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
