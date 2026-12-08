import { PassThrough } from 'node:stream';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CloudinaryService } from './cloudinary.service.js';

function createConfigService(values: Record<string, string | undefined>): ConfigService {
  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('CloudinaryService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('disables Cloudinary when required env vars are missing', () => {
    const service = new CloudinaryService(createConfigService({}));
    expect(service.isEnabled()).toBe(false);
  });

  it('enables Cloudinary and uploads buffer via upload_stream when configured', async () => {
    const configSpy = vi.spyOn(cloudinary, 'config').mockReturnValue({} as never);
    const uploadSpy = vi
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation((_options, callback) => {
        const stream = new PassThrough();
        stream.on('finish', () => {
          callback?.(undefined, {
            public_id: 'car-rent/cars/sample-id',
            secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/car-rent/cars/sample-id.png',
          } as never);
        });
        return stream as never;
      });

    const service = new CloudinaryService(
      createConfigService({
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
        CLOUDINARY_FOLDER: 'car-rent/cars',
      }),
    );

    expect(service.isEnabled()).toBe(true);
    expect(configSpy).toHaveBeenCalledWith({
      cloud_name: 'demo',
      api_key: 'key',
      api_secret: 'secret',
      secure: true,
    });

    const file = {
      originalname: 'car.png',
      mimetype: 'image/png',
      size: 4,
      buffer: Buffer.from([1, 2, 3, 4]),
    } as Express.Multer.File;

    const result = await service.uploadCarImage(file);
    expect(uploadSpy).toHaveBeenCalledWith(
      { folder: 'car-rent/cars', resource_type: 'image' },
      expect.any(Function),
    );
    expect(result).toEqual({
      filename: 'car-rent/cars/sample-id',
      path: 'https://res.cloudinary.com/demo/image/upload/v1/car-rent/cars/sample-id.png',
      url: 'https://res.cloudinary.com/demo/image/upload/v1/car-rent/cars/sample-id.png',
    });
  });

  it('extracts public_id from Cloudinary URLs', () => {
    const service = new CloudinaryService(createConfigService({}));

    expect(
      service.extractPublicId(
        'https://res.cloudinary.com/demo/image/upload/v1700000000/car-rent/cars/abc123.webp',
      ),
    ).toBe('car-rent/cars/abc123');

    expect(
      service.extractPublicId(
        'https://res.cloudinary.com/demo/image/upload/c_scale,w_500/v123/car-rent/cars/abc123.jpg',
      ),
    ).toBe('car-rent/cars/abc123');

    expect(
      service.extractPublicId(
        'https://res.cloudinary.com/demo/image/upload/car-rent/cars/abc123.png',
      ),
    ).toBe('car-rent/cars/abc123');

    expect(service.extractPublicId('https://example.com/uploads/car.png')).toBeNull();
    expect(service.extractPublicId('/uploads/cars/local.png')).toBeNull();
  });

  it('deletes Cloudinary image by extracted public_id when enabled', async () => {
    vi.spyOn(cloudinary, 'config').mockReturnValue({} as never);
    const destroySpy = vi
      .spyOn(cloudinary.uploader, 'destroy')
      .mockResolvedValue({ result: 'ok' } as never);

    const service = new CloudinaryService(
      createConfigService({
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
      }),
    );

    await service.deleteImage(
      'https://res.cloudinary.com/demo/image/upload/v1700000000/car-rent/cars/abc123.webp',
    );

    expect(destroySpy).toHaveBeenCalledWith('car-rent/cars/abc123', {
      resource_type: 'image',
    });
  });
});
