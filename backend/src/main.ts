import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true,
  });

  const trusted = process.env.TRUSTED_PROXY_ADDRESSES;
  if (trusted)
    app
      .getHttpAdapter()
      .getInstance()
      .set(
        'trust proxy',
        trusted.split(',').map((ip) => ip.trim()),
      );
  app.enableShutdownHooks();
  app.use(cookieParser());
  app.use(
    (_req: unknown, res: import('express').Response, next: () => void) => {
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      next();
    },
  );
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()) ?? [
      'http://localhost:3000',
    ],
    credentials: true,
    exposedHeaders: ['X-Next-Cursor'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(process.env.PORT ?? 5000);
}
await bootstrap();
