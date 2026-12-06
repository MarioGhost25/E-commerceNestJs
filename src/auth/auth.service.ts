import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';

import * as bcrypt from 'bcrypt';
import { isUUID } from 'class-validator';

import { LoginAuthDto, RegisterUserDto } from './dto';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    private readonly jwtService: JwtService,
  ) {}

  async register(registerUserDto: RegisterUserDto) {
    try {
      const { password, name, email } = registerUserDto;

      const user = this.userRepository.create({
        name,
        email,
        password: await bcrypt.hash(password, 10),
      });

      await this.userRepository.save(user);

      return {
        id: user.id,
        name,
        email,
        accessToken: this.getJwtAccessToken({
          id: user.id,
          token: 'accessToken',
        }),
        refreshToken: this.getJwtRefreshToken({
          id: user.id,
          token: 'refreshToken',
        }),
      };
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login(loginAuthDto: LoginAuthDto) {
    const { email, password } = loginAuthDto;

    const user = await this.userRepository.findOne({
      where: { email },
      select: { email: true, password: true, id: true, name: true },
    });

    if (!user) throw new UnauthorizedException('Credentials are not valid');

    if (!(await bcrypt.compare(password, user.password)))
      throw new UnauthorizedException('Credentials are not valid');

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      accessToken: this.getJwtAccessToken({
        id: user.id,
        token: 'accessToken',
      }),
      refreshToken: this.getJwtRefreshToken({
        id: user.id,
        token: 'refreshToken',
      }),
    };
  }

  async findUser(id: string) {
    const user = await this.userRepository.findOne({
      where: { id },
    });

    if (!user) throw new UnauthorizedException();

    return user;
  }

  async refreshToken(refreshToken: string) {
    if (!refreshToken)
      throw new UnauthorizedException('Refresh token is required');

    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    if (payload.token !== 'refreshToken' || !isUUID(payload.id)) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.findUser(payload.id);
    return {
      accessToken: this.getJwtAccessToken({
        id: user.id,
        token: 'accessToken',
      }),
    };
  }

  private getJwtAccessToken(payload: JwtPayload) {
    const token = this.jwtService.sign(payload, {
      expiresIn: '10m',
    });
    return token;
  }

  private getJwtRefreshToken(payload: JwtPayload) {
    const token = this.jwtService.sign(payload, {
      expiresIn: '1h',
    });
    return token;
  }
}
