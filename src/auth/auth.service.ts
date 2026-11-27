import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';

import * as bcrypt from 'bcrypt';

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
        token: this.getJwtToken({ id: user.id }),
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
      token: this.getJwtToken({ id: user.id }),
    };
  }

  async findUser(id: string) {
    const user = await this.userRepository.findOne({
      where: { id },
    });

    if (!user) throw new UnauthorizedException();

    return user;
  }

  private getJwtToken(payload: JwtPayload) {
    const token = this.jwtService.sign(payload);
    return token;
  }
}
