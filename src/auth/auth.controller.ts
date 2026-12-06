import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  HttpCode,
  HttpStatus,
  Res,
  Req,
} from '@nestjs/common';
import { CurrentUser } from './decorators/get-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { AuthenticatedUser } from './decorators/get-user.decorator';
import { AuthService } from './auth.service';
import { LoginAuthDto, RegisterUserDto } from './dto';
import { Request, Response } from 'express';
import { extractJwtFromCookie, setJwtCookie } from './security/cookie.helper';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async create(
    @Body() createUserDto: RegisterUserDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const {id, name, email, accessToken, refreshToken } = await this.authService.register(createUserDto);
    setJwtCookie(res, refreshToken)
    return {
      id,
      name,
      email,
      accessToken
    }
  }


  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() loginAuthDto: LoginAuthDto, 
    @Res({ passthrough: true }) res: Response 
  ) {
    const { refreshToken, id, name, email, accessToken} = await this.authService.login(loginAuthDto);
    setJwtCookie(res, refreshToken)
    return {
      id, 
      name,
      email,
      accessToken
    }
  }

  @Post()
  async refreshAtRoot(@Req() req: Request) {
    const { accessToken } = await this.refreshToken(req);
    return accessToken;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refreshToken(@Req() req: Request) {
    return this.authService.refreshToken(extractJwtFromCookie(req));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id, name: user.name, email: user.email };
  }
}
