export function assertProductionStartupEnv(): void {
  const isProd = process.env.NODE_ENV === 'production';

  const requiredAlways = ['DATABASE_URL'];
  const requiredProd = [
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'ENCRYPTION_KEY',
    'CORS_ORIGINS',
    'STOREFRONT_URL',
  ];

  const missing: string[] = [];
  for (const key of requiredAlways) {
    if (!process.env[key] || process.env[key]!.trim().length === 0) {
      missing.push(key);
    }
  }

  if (isProd) {
    for (const key of requiredProd) {
      const v = process.env[key]?.trim();
      if (!v) missing.push(key);
    }
    if (missing.length > 0) {
      throw new Error(
        `FATAL: Missing required production environment variable(s): ${missing.join(', ')}`,
      );
    }

    const accessSecret = process.env.JWT_ACCESS_SECRET!.trim();
    const refreshSecret = process.env.JWT_REFRESH_SECRET!.trim();
    if (accessSecret.length < 32 || refreshSecret.length < 32) {
      throw new Error(
        'FATAL: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must each be at least 32 characters in production.',
      );
    }

    const corsOrigins = process.env.CORS_ORIGINS!
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const origin of corsOrigins) {
      if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
        throw new Error(`FATAL: Localhost origin "${origin}" is forbidden in production CORS_ORIGINS.`);
      }
      if (!origin.startsWith('https://')) {
        throw new Error(`FATAL: CORS_ORIGINS must use HTTPS in production ("${origin}").`);
      }
    }
  }
}

export function getAllowedCorsOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS?.trim();
  if (raw) {
    return raw
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean);
  }
  if (process.env.NODE_ENV !== 'production') {
    return ['http://localhost:3000', 'http://localhost:3001'];
  }
  return [];
}

export function getIntegrationReadiness() {
  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
  );
  const razorpayWebhookConfigured = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim());
  const cloudinaryConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim(),
  );
  const resendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
  const shiprocketConfigured = Boolean(
    process.env.SHIPROCKET_EMAIL?.trim() && process.env.SHIPROCKET_PASSWORD?.trim(),
  );

  return {
    razorpayConfigured,
    razorpayWebhookConfigured,
    cloudinaryConfigured,
    resendConfigured,
    shiprocketConfigured,
  };
}
