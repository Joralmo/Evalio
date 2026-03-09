import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './../src/app.module';
import type { HealthStatus } from './../src/health/health.service';

process.env.NODE_ENV ??= 'test';
process.env.PORT ??= '3001';
process.env.API_PREFIX ??= 'api';
process.env.CORS_ORIGIN ??= 'http://localhost:3000';
process.env.CORS_CREDENTIALS ??= 'false';
process.env.JWT_SECRET ??= 'test-secret';
process.env.JWT_EXPIRES_IN ??= '1d';
process.env.BCRYPT_SALT_ROUNDS ??= '4';
process.env.DATABASE_URL ??=
  'postgresql://postgres:postgres@localhost:5432/evalio_test?schema=public';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    const configService = app.get(ConfigService);
    app.setGlobalPrefix(configService.get<string>('app.apiPrefix') ?? 'api');
    await app.init();
  });

  it('/api/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect(({ body }: { body: HealthStatus }) => {
        expect(body.name).toBe('Evalio API');
        expect(body.status).toBe('ok');
        expect(typeof body.timestamp).toBe('string');
      });
  });
});
