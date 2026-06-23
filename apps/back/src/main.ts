import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);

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
