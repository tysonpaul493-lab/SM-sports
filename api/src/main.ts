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

function validateProductionEnv(logger: Logger) {
  if (process.env.NODE_ENV !== 'production') return;

  const missing: string[] = [];
  if (!process.env.DATABASE_URL?.trim()) missing.push('DATABASE_URL');

  const secretVars = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'ENCRYPTION_KEY'] as const;
  for (const name of secretVars) {
    const val = process.env[name]?.trim();
    if (!val || val.length < 32 || val.startsWith('dev_') || val.includes('change_me')) {
      missing.push(`${name} (must be a non-default secret >= 32 chars)`);
    }
  }

  const hasCorsOrOrigin = Boolean(
    process.env.CORS_ORIGINS?.trim() ||
      process.env.STOREFRONT_URL?.trim() ||
      process.env.ADMIN_URL?.trim(),
  );
  if (!hasCorsOrOrigin) {
    missing.push('CORS_ORIGINS (or STOREFRONT_URL / ADMIN_URL)');
  }

  if (missing.length > 0) {
    const msg = `Refusing to start API in production without valid configuration:\n - ${missing.join('\n - ')}`;
    logger.error(msg);
    throw new Error(msg);
  }

  if ((process.env.STORAGE_PROVIDER ?? 'local').toLowerCase() === 'local') {
    logger.warn('STORAGE_PROVIDER=local in production; configure Cloudinary for durable media persistence.');
  }
  if (!process.env.RESEND_API_KEY?.trim()) {
    logger.warn('RESEND_API_KEY not configured; transactional emails will log only.');
  }
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  validateProductionEnv(logger);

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
        ...(
          process.env.CORS_ORIGINS ??
          (process.env.NODE_ENV !== 'production'
            ? 'http://localhost:3000,http://localhost:3001'
            : '')
        ).split(','),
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

  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
  logger.log(`SM Sports API listening on port ${port}`);
  logger.log(`Swagger Docs mounted at /api/docs`);
}

void bootstrap();
