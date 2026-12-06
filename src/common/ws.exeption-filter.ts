import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { Socket } from 'socket.io';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<Socket>();
    if (
      !(exception instanceof HttpException) &&
      !(exception instanceof WsException)
    ) {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
      client.emit('error', {
        statusCode: 500,
        message: 'Unable to process the auction request',
      });
      return;
    }
    const detail =
      exception instanceof HttpException
        ? exception.getResponse()
        : exception.getError();

    client.emit(
      'error',
      typeof detail === 'string' ? { message: detail } : detail,
    );
  }
}
