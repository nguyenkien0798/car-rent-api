import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { resolveAssetUrl } from './asset-url.util.js';
import { t } from './i18n/messages.js';

export interface StoredImageResult {
  filename: string;
  path: string;
  url: string;
}

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);
  private readonly enabled: boolean;
  private readonly folder: string;

  constructor(private readonly configService: ConfigService) {
    const cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME')?.trim();
    const apiKey = this.configService.get<string>('CLOUDINARY_API_KEY')?.trim();
    const apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET')?.trim();

    this.folder =
      this.configService.get<string>('CLOUDINARY_FOLDER')?.trim() || 'car-rent/cars';
    this.enabled = Boolean(cloudName && apiKey && apiSecret);

    if (this.enabled) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
      this.logger.log(`Cloudinary storage enabled (folder: ${this.folder})`);
    } else {
      this.logger.warn(
        'Cloudinary env vars not set; falling back to local disk storage (uploads/cars)',
      );
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async uploadCarImage(file: Express.Multer.File): Promise<StoredImageResult> {
    if (this.enabled) {
      const uploaded = await this.uploadBufferToCloudinary(file.buffer);
      return {
        filename: uploaded.public_id,
        path: uploaded.secure_url,
        url: uploaded.secure_url,
      };
    }

    return this.saveToLocalDisk(file);
  }

  async deleteImage(imageUrl: string): Promise<void> {
    if (!imageUrl) {
      return;
    }

    if (imageUrl.startsWith('/uploads/cars/')) {
      const filename = imageUrl.replace('/uploads/cars/', '');
      if (!filename.includes('..') && !filename.includes('/') && !filename.includes('\\')) {
        const fullPath = join(process.cwd(), 'uploads', 'cars', filename);
        await unlink(fullPath).catch(() => undefined);
      }
      return;
    }

    if (!this.enabled) {
      return;
    }

    const publicId = this.extractPublicId(imageUrl);
    if (!publicId) {
      return;
    }

    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to delete Cloudinary image "${publicId}": ${message}`);
    }
  }

  extractPublicId(imageUrl: string): string | null {
    try {
      const parsed = new URL(imageUrl);
      if (parsed.hostname !== 'res.cloudinary.com') {
        return null;
      }

      const marker = '/upload/';
      const idx = parsed.pathname.indexOf(marker);
      if (idx === -1) {
        return null;
      }

      const rest = parsed.pathname.slice(idx + marker.length);
      const segments = rest.split('/').filter(Boolean);
      if (segments.length === 0) {
        return null;
      }

      const versionIndex = segments.findIndex((seg) => /^v\d+$/.test(seg));
      const publicIdSegments =
        versionIndex !== -1 ? segments.slice(versionIndex + 1) : segments;

      if (publicIdSegments.length === 0) {
        return null;
      }

      const withExt = decodeURIComponent(publicIdSegments.join('/'));
      return withExt.replace(/\.[^/.]+$/, '');
    } catch {
      return null;
    }
  }

  private uploadBufferToCloudinary(buffer: Buffer): Promise<UploadApiResponse> {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: this.folder,
          resource_type: 'image',
        },
        (error, result) => {
          if (error || !result) {
            this.logger.error(
              `Cloudinary upload failed: ${error?.message ?? 'Unknown error'}`,
            );
            reject(new InternalServerErrorException(t('CAR_IMAGE_UPLOAD_FAILED')));
            return;
          }
          resolve(result);
        },
      );
      stream.end(buffer);
    });
  }

  private async saveToLocalDisk(file: Express.Multer.File): Promise<StoredImageResult> {
    const dest = join(process.cwd(), 'uploads', 'cars');
    await mkdir(dest, { recursive: true });

    const ext = extname(file.originalname).toLowerCase() || '.png';
    const filename = `car-${Date.now()}-${randomBytes(6).toString('hex')}${ext}`;
    await writeFile(join(dest, filename), file.buffer);

    const path = `/uploads/cars/${filename}`;
    return {
      filename,
      path,
      url: resolveAssetUrl(path),
    };
  }
}
