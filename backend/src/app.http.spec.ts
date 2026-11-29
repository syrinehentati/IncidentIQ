import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { CSRF_HEADER, CSRF_VALUE, SESSION_COOKIE } from './auth/auth.constants';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { TicketsController } from './tickets/tickets.controller';
import { TicketsService } from './tickets/tickets.service';
import { GroupsController, UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

/**
 * HTTP-level checks of the API boundary with the real auth guard, JWT,
 * cookies, validation and rate limiting (services are mocked).
 */
describe('API boundary (HTTP)', () => {
  let app: INestApplication;
  let tickets: Record<string, jest.Mock>;
  let users: Record<string, jest.Mock>;

  const NET = '11111111-1111-4111-8111-111111111111';
  const people: Record<string, any> = {
    'admin@x.io': { id: 'u-admin', email: 'admin@x.io', name: 'Ada', role: 'admin', groups: [] },
    'agent@x.io': { id: 'u-agent', email: 'agent@x.io', name: 'Noor', role: 'agent', groups: [{ id: NET, name: 'Net' }] },
  };
  let hash: string;

  const valid = {
    ticket_id: 'TKT-1',
    title: 'Login fails',
    description: 'users blocked',
    severity: 'high',
    logs: ['ERR 401'],
  };

  beforeAll(async () => {
    hash = await bcrypt.hash('correct-horse', 4);
  });

  beforeEach(async () => {
    tickets = {
      findAll: jest.fn(async () => []),
      createAndAnalyze: jest.fn(async (dto) => dto),
      analyzeBulk: jest.fn(async () => []),
      resolve: jest.fn(async (_id, dto) => dto),
    };
    users = {
      findByEmailWithPassword: jest.fn(async (email: string) =>
        people[email] ? { ...people[email], password_hash: hash } : null,
      ),
      findById: jest.fn(async (id: string) =>
        Object.values(people).find((p) => p.id === id) ?? null,
      ),
      findAll: jest.fn(async () => Object.values(people)),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
        JwtModule.register({ secret: 'x'.repeat(32), signOptions: { expiresIn: 3600 } }),
      ],
      controllers: [AuthController, TicketsController, UsersController, GroupsController],
      providers: [
        AuthService,
        { provide: TicketsService, useValue: tickets },
        { provide: UsersService, useValue: users },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
  });

  afterEach(() => app.close());

  /** Logs in and returns the session cookie. */
  async function login(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .set(CSRF_HEADER, CSRF_VALUE)
      .send({ email, password: 'correct-horse' })
      .expect(200);
    return [res.headers['set-cookie']].flat()[0].split(';')[0];
  }

  const post = (url: string, cookie: string) =>
    request(app.getHttpServer()).post(url).set('Cookie', cookie).set(CSRF_HEADER, CSRF_VALUE);

  describe('authentication', () => {
    it('rejects requests without a session', async () => {
      await request(app.getHttpServer()).get('/tickets').expect(401);
    });

    it('sets an httpOnly session cookie on login and never returns the hash', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .set(CSRF_HEADER, CSRF_VALUE)
        .send({ email: 'agent@x.io', password: 'correct-horse' })
        .expect(200);

      const cookie = [res.headers['set-cookie']].flat()[0];
      expect(cookie).toContain(`${SESSION_COOKIE}=`);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(res.body).toMatchObject({ email: 'agent@x.io', role: 'agent' });
      expect(JSON.stringify(res.body)).not.toContain('password');
    });

    it('rejects a wrong password with the same message as an unknown email', async () => {
      const wrong = await request(app.getHttpServer())
        .post('/auth/login')
        .set(CSRF_HEADER, CSRF_VALUE)
        .send({ email: 'agent@x.io', password: 'nope-nope' })
        .expect(401);
      const unknown = await request(app.getHttpServer())
        .post('/auth/login')
        .set(CSRF_HEADER, CSRF_VALUE)
        .send({ email: 'ghost@x.io', password: 'nope-nope' })
        .expect(401);
      expect(wrong.body.message).toBe(unknown.body.message);
    });

    it('accepts the session cookie and passes the user to services', async () => {
      const cookie = await login('agent@x.io');
      await request(app.getHttpServer()).get('/tickets').set('Cookie', cookie).expect(200);
      expect(tickets.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'u-agent', role: 'agent', groupIds: [NET] }),
      );
    });

    it('rejects a tampered session token', async () => {
      await request(app.getHttpServer())
        .get('/tickets')
        .set('Cookie', `${SESSION_COOKIE}=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1LWFkbWluIn0.forged`)
        .expect(401);
    });

    it('rejects state-changing requests without the CSRF header', async () => {
      const cookie = await login('agent@x.io');
      await request(app.getHttpServer())
        .post('/tickets')
        .set('Cookie', cookie)
        .send(valid)
        .expect(403);
      expect(tickets.createAndAnalyze).not.toHaveBeenCalled();
    });
  });

  describe('roles', () => {
    it('forbids agents from admin-only routes', async () => {
      const cookie = await login('agent@x.io');
      await request(app.getHttpServer()).get('/users').set('Cookie', cookie).expect(403);
      await post('/tickets/bulk-analyze', cookie).send({}).expect(403);
    });

    it('allows admins on admin-only routes', async () => {
      const cookie = await login('admin@x.io');
      await request(app.getHttpServer()).get('/users').set('Cookie', cookie).expect(200);
    });

    it('lets agents read the directory without exposing emails', async () => {
      const cookie = await login('agent@x.io');
      const res = await request(app.getHttpServer())
        .get('/users/directory')
        .set('Cookie', cookie)
        .expect(200);
      expect(JSON.stringify(res.body)).not.toContain('@');
    });
  });

  describe('validation and limits', () => {
    it('strips server-owned fields a client tries to set on create', async () => {
      const cookie = await login('agent@x.io');
      await post('/tickets', cookie)
        .send({ ...valid, status: 'resolved', analysis: { fake: true }, created_by_id: 'u-admin' })
        .expect(201);

      const dto = tickets.createAndAnalyze.mock.calls[0][0];
      expect(dto).not.toHaveProperty('status');
      expect(dto).not.toHaveProperty('analysis');
      expect(dto).not.toHaveProperty('created_by_id');
    });

    it('rejects oversized input before it reaches the model', async () => {
      const cookie = await login('agent@x.io');
      await post('/tickets', cookie)
        .send({ ...valid, description: 'x'.repeat(10_001) })
        .expect(400);
      expect(tickets.createAndAnalyze).not.toHaveBeenCalled();
    });

    it('validates each ticket in a bulk request and caps the batch', async () => {
      const cookie = await login('admin@x.io');
      await post('/tickets/bulk-analyze', cookie)
        .send({ tickets: [{ ...valid, title: '' }] })
        .expect(400);
      const many = Array.from({ length: 51 }, (_, i) => ({ ...valid, ticket_id: `T-${i}` }));
      await post('/tickets/bulk-analyze', cookie).send({ tickets: many }).expect(400);
      expect(tickets.analyzeBulk).not.toHaveBeenCalled();
    });

    it('rate-limits bulk analysis', async () => {
      const cookie = await login('admin@x.io');
      await post('/tickets/bulk-analyze', cookie).send({}).expect(201);
      await post('/tickets/bulk-analyze', cookie).send({}).expect(201);
      const res = await post('/tickets/bulk-analyze', cookie).send({}).expect(429);
      expect(res.headers['retry-after']).toBeDefined();
    });

    it('rate-limits login attempts', async () => {
      const server = app.getHttpServer();
      for (let i = 0; i < 10; i++) {
        await request(server)
          .post('/auth/login')
          .set(CSRF_HEADER, CSRF_VALUE)
          .send({ email: 'agent@x.io', password: 'wrong-guess' })
          .expect(401);
      }
      await request(server)
        .post('/auth/login')
        .set(CSRF_HEADER, CSRF_VALUE)
        .send({ email: 'agent@x.io', password: 'wrong-guess' })
        .expect(429);
    });

    it('rejects an unknown outcome when resolving', async () => {
      const cookie = await login('agent@x.io');
      await post('/tickets/TKT-1/resolve', cookie)
        .send({ resolution: ['fix'], outcome: 'maybe' })
        .expect(400);
      expect(tickets.resolve).not.toHaveBeenCalled();
    });
  });
});
