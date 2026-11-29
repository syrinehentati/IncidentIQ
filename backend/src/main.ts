import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

/**
 * Origins allowed to call the API with credentials. Set CORS_ORIGINS to a
 * comma-separated list in production; by default any localhost port is allowed.
 */
function corsOrigin(): (string | RegExp)[] {
  const list = process.env.CORS_ORIGINS?.split(',').map((o) => o.trim()).filter(Boolean);
  return list?.length ? list : [/^http:\/\/localhost(:\d+)?$/];
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Behind a reverse proxy (Render, Fly, nginx...) set TRUST_PROXY=1 so rate
  // limiting sees the real client IP instead of the proxy's.
  if (process.env.TRUST_PROXY) {
    app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  }

  app.use(cookieParser());
  app.enableCors({ origin: corsOrigin(), credentials: true });
  // whitelist strips fields a DTO does not declare, so clients cannot set
  // server-owned columns such as `analysis` or `status` on create.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
