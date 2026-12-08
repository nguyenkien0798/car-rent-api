import 'dotenv/config';
import { readdir } from 'node:fs/promises';
import { extname, join, parse } from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.svg']);

async function migrateImagesToCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  const folder = process.env.CLOUDINARY_FOLDER?.trim() || 'car-rent/cars';
  const connectionString = process.env.DATABASE_URL?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET in .env',
    );
  }
  if (!connectionString) {
    throw new Error('Missing DATABASE_URL in .env');
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  const uploadsDir = join(process.cwd(), 'uploads', 'cars');
  const entries = await readdir(uploadsDir, { withFileTypes: true });
  const imageFiles = entries
    .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort();

  console.log(`Found ${imageFiles.length} local images in uploads/cars`);

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  let uploadedCount = 0;
  let updatedCarsCount = 0;
  let updatedCarImagesCount = 0;

  try {
    for (const filename of imageFiles) {
      const fullPath = join(uploadsDir, filename);
      const { name: publicId } = parse(filename);
      const localPath = `/uploads/cars/${filename}`;

      const result = await cloudinary.uploader.upload(fullPath, {
        folder,
        public_id: publicId,
        overwrite: false,
        unique_filename: false,
        resource_type: 'image',
      });

      uploadedCount += 1;
      const secureUrl = result.secure_url;

      const updatedCars = await db
        .update(schema.cars)
        .set({ thumbnailUrl: secureUrl })
        .where(eq(schema.cars.thumbnailUrl, localPath))
        .returning({ id: schema.cars.id });

      const updatedImages = await db
        .update(schema.carImages)
        .set({ imageUrl: secureUrl })
        .where(eq(schema.carImages.imageUrl, localPath))
        .returning({ id: schema.carImages.id });

      updatedCarsCount += updatedCars.length;
      updatedCarImagesCount += updatedImages.length;

      console.log(
        `[${uploadedCount}/${imageFiles.length}] ${filename} -> ${secureUrl} (cars: ${updatedCars.length}, car_images: ${updatedImages.length})`,
      );
    }

    console.log('\nMigration completed!');
    console.log(`- Images uploaded/verified on Cloudinary: ${uploadedCount}`);
    console.log(`- cars.thumbnail_url rows updated: ${updatedCarsCount}`);
    console.log(`- car_images.image_url rows updated: ${updatedCarImagesCount}`);
  } finally {
    await pool.end();
  }
}

await migrateImagesToCloudinary().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
