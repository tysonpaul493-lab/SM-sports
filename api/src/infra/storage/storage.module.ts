import {
  BadRequestException,
  Global,
  Injectable,
  Logger,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export interface UploadedImageAsset {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  responsiveUrls: {
    thumbnail: string;
    card: string;
    detail: string;
  };
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  private readonly apiKey = process.env.CLOUDINARY_API_KEY?.trim() || '';
  private readonly apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || '';
  private readonly folder = process.env.CLOUDINARY_FOLDER?.trim() || 'sm-sports/products';

  constructor() {
    if (this.isConfigured()) {
      cloudinary.config({
        cloud_name: this.cloudName,
        api_key: this.apiKey,
        api_secret: this.apiSecret,
        secure: true,
      });
    }
  }

  isConfigured(): boolean {
    return Boolean(this.cloudName && this.apiKey && this.apiSecret);
  }

  private assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Cloudinary media storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
      );
    }
  }

  validateImageBuffer(buffer: Buffer, mimetype: string): void {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('Uploaded image file is empty');
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new BadRequestException('Image file exceeds maximum allowed size of 8 MB');
    }
    const normalizedMime = mimetype.toLowerCase().trim();
    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      throw new BadRequestException(
        'Unsupported image MIME type. Allowed formats: JPEG, PNG, WebP, AVIF',
      );
    }

    const isJpeg =
      buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer.length >= 4 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    const isAvif =
      buffer.length >= 12 &&
      buffer.subarray(4, 8).toString('ascii') === 'ftyp' &&
      (buffer.subarray(8, 12).toString('ascii') === 'avif' ||
        buffer.subarray(8, 12).toString('ascii') === 'avis');

    if (!isJpeg && !isPng && !isWebp && !isAvif) {
      throw new BadRequestException('Invalid image binary header signature');
    }
  }

  buildResponsiveImageUrls(urlOrPublicId: string): {
    thumbnail: string;
    card: string;
    detail: string;
  } {
    if (!this.isConfigured() || urlOrPublicId.startsWith('/')) {
      return {
        thumbnail: urlOrPublicId,
        card: urlOrPublicId,
        detail: urlOrPublicId,
      };
    }

    if (urlOrPublicId.startsWith('http://') || urlOrPublicId.startsWith('https://')) {
      return {
        thumbnail: urlOrPublicId,
        card: urlOrPublicId,
        detail: urlOrPublicId,
      };
    }

    return {
      thumbnail: cloudinary.url(urlOrPublicId, {
        width: 240,
        height: 240,
        crop: 'fill',
        quality: 'auto',
        fetch_format: 'auto',
        secure: true,
      }),
      card: cloudinary.url(urlOrPublicId, {
        width: 640,
        height: 640,
        crop: 'limit',
        quality: 'auto',
        fetch_format: 'auto',
        secure: true,
      }),
      detail: cloudinary.url(urlOrPublicId, {
        width: 1400,
        height: 1400,
        crop: 'limit',
        quality: 'auto',
        fetch_format: 'auto',
        secure: true,
      }),
    };
  }

  createSignedUploadParams(folderOverride?: string) {
    this.assertConfigured();
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = folderOverride?.trim() || this.folder;
    const paramsToSign = { timestamp, folder };
    const signature = cloudinary.utils.api_sign_request(paramsToSign, this.apiSecret);
    return {
      cloudName: this.cloudName,
      apiKey: this.apiKey,
      timestamp,
      folder,
      signature,
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`,
    };
  }

  async uploadImage(
    buffer: Buffer,
    mimetype: string,
    folderOverride?: string,
  ): Promise<UploadedImageAsset> {
    this.assertConfigured();
    this.validateImageBuffer(buffer, mimetype);
    const folder = folderOverride?.trim() || this.folder;

    const uploaded = await new Promise<{
      secure_url: string;
      public_id: string;
      width?: number;
      height?: number;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          use_filename: false,
          unique_filename: true,
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) {
            return reject(error ?? new Error('Cloudinary upload returned empty result'));
          }
          resolve(result);
        },
      );
      stream.end(buffer);
    });

    return {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      width: uploaded.width,
      height: uploaded.height,
      responsiveUrls: this.buildResponsiveImageUrls(uploaded.public_id),
    };
  }

  async deleteImage(publicId?: string | null): Promise<void> {
    if (!publicId || !this.isConfigured()) return;
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    } catch (err) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
