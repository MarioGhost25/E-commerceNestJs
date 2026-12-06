import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import type { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';
import { Socket } from 'socket.io';
import { AuthService } from 'src/auth/auth.service';
import { isUUID } from 'class-validator';

@Injectable()
export class WsAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
  ) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const client: Socket = ctx.switchToWs().getClient<Socket>();

    const [type, token] =
      client.handshake.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) {
      throw new WsException('A Bearer token is required');
    }

    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(token);
    } catch {
      throw new WsException('Invalid or expired token');
    }

    if (!isUUID(payload.id) || payload.token !== 'accessToken') {
      throw new WsException('Invalid access token');
    }
    const userAuth = await this.authService.findUser(payload.id);

    (client.handshake as any).user = userAuth;
    return true;
  }
}
