import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import cookieParser = require('cookie-parser');
import type { Server } from 'node:http';
import * as bcrypt from 'bcrypt';
import { QueryFailedError } from 'typeorm';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy';
import { User } from '../src/auth/entities/user.entity';
import { PostController } from '../src/post/post.controller';
import { PostService } from '../src/post/post.service';

// HTTP integration with real JWT, guards, DTOs and bcrypt; persistence is mocked.
describe('Auth and Post HTTP', () => {
  let app: INestApplication<Server>;
  let token: string;
  let jwt: JwtService;
  const user = {
    id: '7a130fba-dcf8-4aeb-9498-ad64171d285f',
    name: 'Owner',
    email: 'owner@example.com',
  };
  const users = {
    findOneBy: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const posts = {
    findOne: jest.fn(),
    create: jest.fn(),
    remove: jest.fn(),
    update: jest.fn(),
    findAll: jest.fn(),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'test-only-secret',
          signOptions: {
            expiresIn: '2h',
          },
        }),
      ],
      controllers: [AuthController, PostController],
      providers: [
        AuthService,
        JwtStrategy,
        { provide: ConfigService, useValue: { get: () => 'test-only-secret' } },
        { provide: getRepositoryToken(User), useValue: users },
        { provide: PostService, useValue: posts },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    jwt = module.get(JwtService);
    token = jwt.sign({ id: user.id, token: 'accessToken' });
  });
  beforeEach(() => {
    jest.resetAllMocks();
    users.findOneBy.mockResolvedValue(user);
  });
  afterAll(async () => {
    await app.close();
  });
  it('requires authentication', async () => {
    await request(app.getHttpServer()).get('/post').expect(401);
  });
  it('returns the current user without a password', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/me')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(response.body).toEqual(user);
  });
  it('rejects tokens whose user no longer exists', async () => {
    users.findOneBy.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/auth/me')
      .auth(token, { type: 'bearer' })
      .expect(401);
  });
  it('rejects signed tokens with a missing id before querying users', async () => {
    await request(app.getHttpServer())
      .get('/auth/me')
      .auth(jwt.sign({}), { type: 'bearer' })
      .expect(401);
    expect(users.findOneBy).not.toHaveBeenCalled();
  });
  it('reports duplicate registration as conflict', async () => {
    users.create.mockImplementation((data: object) => data);
    users.save.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate'), { code: '23505' }),
      ),
    );
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ name: user.name, email: user.email, password: 'Password123' })
      .expect(409);
  });
  it('rejects malformed UUIDs before calling the post service', async () => {
    await request(app.getHttpServer())
      .get('/post/not-a-uuid')
      .auth(token, { type: 'bearer' })
      .expect(400);
    expect(posts.findOne).not.toHaveBeenCalled();
  });
  it('creates with the authenticated owner and returns 201', async () => {
    const dto = {
      name: 'Camera',
      description: 'A working camera',
      startingPrice: '100.00',
    };
    posts.create.mockResolvedValue({ ...dto, userId: user.id });
    await request(app.getHttpServer())
      .post('/post')
      .auth(token, { type: 'bearer' })
      .send(dto)
      .expect(201);
    expect(posts.create).toHaveBeenCalledWith(dto, user.id);
  });
  it('registers with a hash and never returns the password', async () => {
    users.create.mockImplementation((data: object) => ({
      ...data,
      id: user.id,
    }));
    users.save.mockResolvedValue(user);
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ name: user.name, email: user.email, password: 'Password123' })
      .expect(201);
    expect((response.body as Record<string, unknown>).password).toBeUndefined();
    expect((response.body as Record<string, unknown>).id).toBe(user.id);
    expect(response.body.refreshToken).toBeUndefined();
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    const saved = (users.save.mock.calls as [{ password: string }][])[0][0];
    expect(saved.password).not.toBe('Password123');
    expect(await bcrypt.compare('Password123', saved.password)).toBe(true);
  });
  it('logs in with 200 and a JWT', async () => {
    users.findOne.mockResolvedValue({
      ...user,
      password: await bcrypt.hash('Password123', 4),
    });
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: 'Password123' })
      .expect(200);
    expect((response.body as Record<string, unknown>).accessToken).toEqual(
      expect.any(String),
    );
    expect((response.body as Record<string, unknown>).password).toBeUndefined();
  });
  it('renews a session with the login cookie and accepts the renewed access token', async () => {
    users.findOne.mockResolvedValueOnce({ ...user, password: await bcrypt.hash('Password123', 4) })
      .mockResolvedValueOnce(user);
    const client = request.agent(app.getHttpServer());
    const login = await client.post('/auth/login')
      .send({ email: user.email, password: 'Password123' }).expect(200);
    expect(login.body.refreshToken).toBeUndefined();
    const renewed = await client.post('/auth/refresh').expect(200);
    await client.get('/auth/me').auth(renewed.body.accessToken, { type: 'bearer' }).expect(200);
  });
  it('rejects missing, invalid, expired and wrong-purpose refresh credentials', async () => {
    const http = request(app.getHttpServer());
    await http.post('/auth/refresh').expect(401);
    const refresh = { id: user.id, token: 'refreshToken' };
    const invalidCookies = ['invalid', token, jwt.sign(refresh, { expiresIn: -1 }),
      jwt.sign({ ...refresh, id: 'invalid' })];
    for (const value of invalidCookies) {
      await http.post('/auth/refresh').set('Cookie', 'jwt=' + value).expect(401);
    }
    await http.get('/auth/me').auth(jwt.sign(refresh), { type: 'bearer' }).expect(401);
    expect(users.findOne).not.toHaveBeenCalled();
  });
  it('uses the same error for unknown email and wrong password', async () => {
    users.findOne.mockResolvedValue(null);
    const missing = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: 'wrong' })
      .expect(401);
    users.findOne.mockResolvedValue({
      ...user,
      password: await bcrypt.hash('Password123', 4),
    });
    const wrong = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: user.email, password: 'wrong' })
      .expect(401);
    expect(wrong.body).toEqual(missing.body);
  });
  it('bounds pagination and deletes with 204', async () => {
    await request(app.getHttpServer())
      .get('/post?limit=101')
      .auth(token, { type: 'bearer' })
      .expect(400);
    await request(app.getHttpServer())
      .delete(`/post/${user.id}`)
      .auth(token, { type: 'bearer' })
      .expect(204);
    expect(posts.remove).toHaveBeenCalledWith(user.id, user.id);
  });
});
