import {
  createParamDecorator,
  ExecutionContext,
  InternalServerErrorException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../entities/user.entity';
import { Socket } from 'socket.io';

export type AuthenticatedUser = Omit<User, 'password'>;
type UserProperty = keyof AuthenticatedUser;
type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

export const CurrentUser = createParamDecorator<
  UserProperty | undefined,
  AuthenticatedUser | AuthenticatedUser[UserProperty]
>((data: UserProperty | undefined, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  let user = req.user;

  const client = ctx.switchToWs().getClient<Socket>() 

  if(!user){
    user = (client.handshake as any).user
  }

  if (!user)
    throw new InternalServerErrorException(
      'CurrentUser requires an authenticated request. Apply JwtAuthGuard to this route.',
    );
  return data === undefined ? user : user[data];
});
