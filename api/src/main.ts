import 'reflect-metadata';
import path from 'node:path';
import fs from 'node:fs/promises';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: false,
      bodyLimit: 10 * 1024 * 1024,
    }),
    { rawBody: true },
  );

  const uploadsDir = path.resolve(process.cwd(), '../uploads');
  await fs.mkdir(uploadsDir, { recursive: true });

  await app.register(fastifyHelmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  const allowedOrigins = Array.from(
    new Set(
      [
        ...(process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:3001').split(','),
        process.env.STOREFRONT_URL ?? '',
        process.env.ADMIN_URL ?? '',
        process.env.NEXT_PUBLIC_STOREFRONT_URL ?? '',
        process.env.NEXT_PUBLIC_ADMIN_URL ?? '',
      ]
        .map((o) => o.trim().replace(/\/$/, ''))
        .filter(Boolean),
    ),
  );

  await app.register(fastifyCors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(fastifyMultipart, {
    limits: {
      fileSize: 10 * 1024 * 1024,
      files: 8,
    },
  });

  await app.register(fastifyStatic, {
    root: uploadsDir,
    prefix: '/uploads/',
    decorateReply: false,
  });

  app.setGlobalPrefix(process.env.API_PREFIX ?? 'api/v1');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('SM Sports Commerce API')
    .setDescription(
      'Production REST API for SM Sports storefront, admin operations, inventory, Razorpay payments, GST invoicing, and analytics.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
  logger.log(`SM Sports API running on http://localhost:${port}`);
  logger.log(`Swagger Docs available at http://localhost:${port}/api/docs`);
}

void bootstrap();
