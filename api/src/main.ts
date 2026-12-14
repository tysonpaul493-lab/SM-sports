import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyMultipart from '@fastify/multipart';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { assertProductionStartupEnv, getAllowedCorsOrigins } from './common/env.config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

for (const candidate of [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')]) {
  if (existsSync(candidate) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(candidate);
  }
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  assertProductionStartupEnv();

  const adapter = new FastifyAdapter({
    logger: process.env.NODE_ENV !== 'production',
    bodyLimit: 10 * 1024 * 1024,
    trustProxy: true,
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    rawBody: true,
  });

  const fastify = app.getHttpAdapter().getInstance();

  await fastify.register(fastifyHelmet as never, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  const allowedOrigins = getAllowedCorsOrigins();
  await fastify.register(fastifyCors as never, {
    origin: (origin: string | undefined, callback: (err: Error | null, allow: boolean) => void) => {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      if (process.env.NODE_ENV !== 'production' && normalized.startsWith('http://localhost:')) {
        return callback(null, true);
      }
      return callback(new Error(`CORS origin "${origin}" rejected`), false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Guest-Session-Id', 'X-Cart-Session', 'X-Requested-With'],
  });

  await fastify.register(fastifyMultipart as never, {
    limits: {
      fileSize: 8 * 1024 * 1024,
      files: 8,
    },
  });

  const apiPrefix = process.env.API_PREFIX ?? 'api/v1';
  app.setGlobalPrefix(apiPrefix);
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('SM Sports API')
      .setDescription('Production REST API for SM Sports Storefront & Admin Portal')
      .setVersion('2.0.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
  logger.log(`SM Sports API running on http://0.0.0.0:${port}/${apiPrefix}`);
}

void bootstrap();
