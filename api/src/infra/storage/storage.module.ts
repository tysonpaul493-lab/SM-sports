import { BadRequestException, Global, Injectable, Logger, Module } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface UploadedMediaResult {
  url: string;
  publicId: string;
  provider: 'cloudinary' | 'r2' | 'local';
  mimeType: string;
  sizeBytes: number;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'video/mp4',
]);

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly uploadsRoot = path.resolve(process.cwd(), '../uploads');

  validateBuffer(buffer: Buffer, mimeType: string, maxBytes = 10 * 1024 * 1024) {
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new BadRequestException(
        `Unsupported file type "${mimeType}". Allowed: JPEG, PNG, WebP, AVIF, MP4`,
      );
    }
    if (buffer.length === 0 || buffer.length > maxBytes) {
      throw new BadRequestException(
        `File size must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))}MB`,
      );
    }
    // Verify file magic bytes for images so spoofed extensions/MIMEs are rejected
    if (mimeType === 'image/png' && buffer.subarray(0, 4).toString('hex') !== '89504e47') {
      throw new BadRequestException('Invalid PNG binary signature');
    }
    if (
      mimeType === 'image/jpeg' &&
      buffer.subarray(0, 2).toString('hex') !== 'ffd8'
    ) {
      throw new BadRequestException('Invalid JPEG binary signature');
    }
  }

  async uploadFile(
    buffer: Buffer,
    originalFilename: string,
    mimeType: string,
    folder = 'products',
  ): Promise<UploadedMediaResult> {
    this.validateBuffer(buffer, mimeType);

    const provider = (process.env.STORAGE_PROVIDER ?? 'local').toLowerCase();
    const ext = path.extname(originalFilename) || this.extForMime(mimeType);
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

    if (
      provider === 'cloudinary' &&
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
    ) {
      return this.uploadToCloudinary(buffer, uniqueName, mimeType, folder);
    }

    await fs.mkdir(path.join(this.uploadsRoot, folder), { recursive: true });
    const dest = path.join(this.uploadsRoot, folder, uniqueName);
    await fs.writeFile(dest, buffer);

    const configuredBase = process.env.API_PUBLIC_URL?.trim();
    if (!configuredBase && process.env.NODE_ENV === 'production') {
      throw new BadRequestException(
        'Configure CLOUDINARY_* credentials or API_PUBLIC_URL before uploading media in production.',
      );
    }
    const baseUrl = (configuredBase || 'http://localhost:4000').replace(/\/$/, '');
    return {
      url: `${baseUrl}/uploads/${folder}/${uniqueName}`,
      publicId: `${folder}/${uniqueName}`,
      provider: 'local',
      mimeType,
      sizeBytes: buffer.length,
    };
  }

  private async uploadToCloudinary(
    buffer: Buffer,
    fileName: string,
    mimeType: string,
    folder: string,
  ): Promise<UploadedMediaResult> {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
    const apiKey = process.env.CLOUDINARY_API_KEY!;
    const apiSecret = process.env.CLOUDINARY_API_SECRET!;
    const timestamp = Math.floor(Date.now() / 1000);
    const fullFolder = `sm-sports/${folder}`;
    const signaturePayload = `folder=${fullFolder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), fileName);
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', fullFolder);
    form.append('signature', signature);

    const resourceType = mimeType.startsWith('video/') ? 'video' : 'image';
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
      { method: 'POST', body: form },
    );

    if (!res.ok) {
      const text = await res.text();
      this.logger.error(`Cloudinary upload failed: ${text}`);
      throw new BadRequestException('Cloud media upload failed');
    }

    const data = (await res.json()) as { secure_url: string; public_id: string };
    return {
      url: data.secure_url,
      publicId: data.public_id,
      provider: 'cloudinary',
      mimeType,
      sizeBytes: buffer.length,
    };
  }

  private extForMime(mimeType: string): string {
    switch (mimeType) {
      case 'image/jpeg':
        return '.jpg';
      case 'image/png':
        return '.png';
      case 'image/webp':
        return '.webp';
      case 'image/avif':
        return '.avif';
      case 'video/mp4':
        return '.mp4';
      default:
        return '.bin';
    }
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
