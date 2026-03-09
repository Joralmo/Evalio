import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);

  const storageProvider = configService.get<string>('storage.provider');
  const localStorageBasePath =
    configService.get<string>('storage.localBasePath') ?? 'uploads';

  if (storageProvider === 'local') {
    const normalizedPrefix = localStorageBasePath.replace(/^\/+|\/+$/g, '');

    app.useStaticAssets(resolve(process.cwd(), localStorageBasePath), {
      prefix: `/${normalizedPrefix}/`,
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const allowedOrigins = configService.get<string[]>('cors.origins') ?? ['*'];
  const corsCredentials =
    configService.get<boolean>('cors.credentials') ?? false;

  app.enableCors({
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    credentials: corsCredentials,
  });

  app.setGlobalPrefix(configService.get<string>('app.apiPrefix') ?? 'api');

  const port = configService.get<number>('app.port') ?? 3001;
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
