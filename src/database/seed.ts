import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { eq, ne } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/car_rent';

async function seed() {
  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  try {
    console.log('Seeding database...');

    // 1. Locations with map coordinates
    const locationData = [
      {
        id: 1,
        name: 'Da Nang',
        nameVi: 'Đà Nẵng',
        address: 'Sân bay Quốc tế Đà Nẵng, Quận Hải Châu, TP. Đà Nẵng',
        latitude: 16.0544,
        longitude: 108.2022,
      },
      {
        id: 2,
        name: 'Quang Nam',
        nameVi: 'Quảng Nam',
        address: 'Phố cổ Hội An, TP. Hội An, Tỉnh Quảng Nam',
        latitude: 15.8801,
        longitude: 108.338,
      },
      {
        id: 3,
        name: 'Ho Chi Minh City',
        nameVi: 'TP. Hồ Chí Minh',
        address: 'Quận 1, Trung tâm TP. Hồ Chí Minh',
        latitude: 10.7769,
        longitude: 106.7009,
      },
      {
        id: 4,
        name: 'Ha Noi',
        nameVi: 'Hà Nội',
        address: 'Quận Hoàn Kiếm, TP. Hà Nội',
        latitude: 21.0285,
        longitude: 105.8542,
      },
      {
        id: 5,
        name: 'Nha Trang',
        nameVi: 'Nha Trang',
        address: 'Đường Trần Phú, TP. Nha Trang, Tỉnh Khánh Hòa',
        latitude: 12.2388,
        longitude: 109.1967,
      },
      {
        id: 6,
        name: 'Da Lat',
        nameVi: 'Đà Lạt',
        address: 'Quảng trường Lâm Viên, TP. Đà Lạt, Tỉnh Lâm Đồng',
        latitude: 11.9404,
        longitude: 108.4583,
      },
      {
        id: 7,
        name: 'Phu Quoc',
        nameVi: 'Phú Quốc',
        address: 'Sân bay Quốc tế Phú Quốc, TP. Phú Quốc, Kiên Giang',
        latitude: 10.227,
        longitude: 103.9672,
      },
    ];

    for (const loc of locationData) {
      await db
        .insert(schema.locations)
        .values(loc)
        .onConflictDoUpdate({
          target: schema.locations.id,
          set: {
            address: loc.address,
            latitude: loc.latitude,
            longitude: loc.longitude,
          },
        });
    }

    // 2. Car types
    const typeNames = ['Sport', 'SUV', 'MPV', 'Sedan', 'Coupe', 'Hatchback'];
    for (const name of typeNames) {
      await db
        .insert(schema.carTypes)
        .values({ name })
        .onConflictDoNothing({ target: schema.carTypes.name });
    }

    const allTypes = await db.select().from(schema.carTypes);
    const typeByName = new Map(allTypes.map((t) => [t.name, t.id]));

    // 3. Cars (idempotent by car name so re-running seed adds newly added cars)
    const existingCars = await db.select({ name: schema.cars.name }).from(schema.cars);
    const existingCarNames = new Set(existingCars.map((c) => c.name));

    const seedCars = [
        {
          name: 'Koenigsegg',
          brand: 'Koenigsegg',
          description:
            'High-performance hypercar engineered for thrilling speed, precision handling, and unforgettable road presence.',
          thumbnailUrl: '/uploads/cars/sport-hypercar.jpg',
          steering: 'Manual',
          gasoline: 90,
          capacity: 2,
          price: 120,
          salePrice: 99,
          avgRating: 4.8,
          carTypeId: typeByName.get('Sport')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Nissan GT - R',
          brand: 'Nissan',
          description:
            'NISMO has become the embodiment of Nissan outstanding performance, inspired by the most unforgiving proving ground, the race track.',
          thumbnailUrl: '/uploads/cars/sport-gtr.jpg',
          steering: 'Manual',
          gasoline: 80,
          capacity: 2,
          price: 100,
          salePrice: 80,
          avgRating: 4.7,
          carTypeId: typeByName.get('Sport')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Rolls - Royce',
          brand: 'Rolls-Royce',
          description:
            'Unmatched luxury sedan crafted for effortless comfort, whisper-quiet cabin refinement, and executive travel.',
          thumbnailUrl: '/uploads/cars/luxury-sedan.jpg',
          steering: 'Automatic',
          gasoline: 70,
          capacity: 4,
          price: 110,
          salePrice: 96,
          avgRating: 4.9,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'All New Rush',
          brand: 'Toyota',
          description:
            'Spacious 6-seat SUV built for family adventures, coastal highways, and confident everyday driving.',
          thumbnailUrl: '/uploads/cars/all-new-rush.jpg',
          steering: 'Manual',
          gasoline: 70,
          capacity: 6,
          price: 80,
          salePrice: 72,
          avgRating: 4.5,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'CR - V',
          brand: 'Honda',
          description:
            'Versatile SUV with generous luggage room, smooth suspension, and fuel-efficient cruising for long trips.',
          thumbnailUrl: '/uploads/cars/modern-suv.jpg',
          steering: 'Automatic',
          gasoline: 80,
          capacity: 6,
          price: 80,
          salePrice: 0,
          avgRating: 4.6,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'All New Terios',
          brand: 'Daihatsu',
          description:
            'Reliable and economical SUV ready for both city errands and mountain getaways around Central Vietnam.',
          thumbnailUrl: '/uploads/cars/all-new-terios.jpg',
          steering: 'Manual',
          gasoline: 90,
          capacity: 6,
          price: 74,
          salePrice: 0,
          avgRating: 4.4,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'MG ZX Exclusice',
          brand: 'MG',
          description:
            'Modern compact hatchback with agile city handling, intuitive infotainment, and comfortable seating.',
          thumbnailUrl: '/uploads/cars/compact-hatchback.jpg',
          steering: 'Automatic',
          gasoline: 70,
          capacity: 4,
          price: 80,
          salePrice: 76,
          avgRating: 4.5,
          carTypeId: typeByName.get('Hatchback')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'New MG ZS',
          brand: 'MG',
          description:
            'Practical family SUV offering elevated visibility, generous legroom, and dependable fuel economy.',
          thumbnailUrl: '/uploads/cars/new-mg-zs.jpg',
          steering: 'Automatic',
          gasoline: 80,
          capacity: 6,
          price: 80,
          salePrice: 0,
          avgRating: 4.3,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Toyota Innova MPV',
          brand: 'Toyota',
          description:
            'Eight-passenger MPV designed for group tours, airport transfers, and comfortable multi-day road trips.',
          thumbnailUrl: '/uploads/cars/toyota-innova-mpv.jpg',
          steering: 'Automatic',
          gasoline: 85,
          capacity: 8,
          price: 90,
          salePrice: 82,
          avgRating: 4.6,
          carTypeId: typeByName.get('MPV')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'BMW M4 Coupe',
          brand: 'BMW',
          description:
            'Athletic two-door coupe blending sharp cornering dynamics with refined grand-touring comfort.',
          thumbnailUrl: '/uploads/cars/bmw-m4-coupe.jpg',
          steering: 'Automatic',
          gasoline: 75,
          capacity: 4,
          price: 130,
          salePrice: 115,
          avgRating: 4.8,
          carTypeId: typeByName.get('Coupe')!,
          locationId: 2,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Porsche 911 Carrera',
          brand: 'Porsche',
          description:
            'Iconic German sports car delivering razor-sharp steering, turbocharged flat-six performance, and timeless styling.',
          thumbnailUrl: '/uploads/cars/porsche-911.jpg',
          steering: 'Automatic',
          gasoline: 75,
          capacity: 2,
          price: 145,
          salePrice: 129,
          avgRating: 4.9,
          carTypeId: typeByName.get('Sport')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Honda Civic RS',
          brand: 'Honda',
          description:
            'Sporty compact sedan featuring responsive turbo power, sleek fastback lines, and advanced driver assistance.',
          thumbnailUrl: '/uploads/cars/honda-civic-rs.jpg',
          steering: 'Automatic',
          gasoline: 65,
          capacity: 4,
          price: 72,
          salePrice: 64,
          avgRating: 4.6,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Volkswagen Golf GTI',
          brand: 'Volkswagen',
          description:
            'Legendary hot hatchback pairing everyday practicality with agile cornering and spirited manual driving.',
          thumbnailUrl: '/uploads/cars/vw-golf-gti.jpg',
          steering: 'Manual',
          gasoline: 65,
          capacity: 4,
          price: 76,
          salePrice: 0,
          avgRating: 4.7,
          carTypeId: typeByName.get('Hatchback')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Ford Mustang GT',
          brand: 'Ford',
          description:
            'American V8 muscle coupe built for exhilarating coastal cruises, unmistakable sound, and bold road presence.',
          thumbnailUrl: '/uploads/cars/ford-mustang-gt.jpg',
          steering: 'Manual',
          gasoline: 85,
          capacity: 4,
          price: 125,
          salePrice: 108,
          avgRating: 4.8,
          carTypeId: typeByName.get('Coupe')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Mercedes-Benz C300 AMG',
          brand: 'Mercedes-Benz',
          description:
            'Executive luxury sedan combining refined German craftsmanship, digital cockpit technology, and effortless highway composure.',
          thumbnailUrl: '/uploads/cars/mercedes-c300.jpg',
          steering: 'Automatic',
          gasoline: 70,
          capacity: 4,
          price: 118,
          salePrice: 102,
          avgRating: 4.8,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Audi Q7 Quattro',
          brand: 'Audi',
          description:
            'Flagship 7-seat luxury SUV with all-wheel-drive confidence, whisper-quiet cabin, and generous luggage space.',
          thumbnailUrl: '/uploads/cars/audi-q7.jpg',
          steering: 'Automatic',
          gasoline: 85,
          capacity: 6,
          price: 135,
          salePrice: 119,
          avgRating: 4.8,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Mazda CX-5 Signature',
          brand: 'Mazda',
          description:
            'Stylish midsize crossover featuring upscale leather interior, balanced handling, and smooth fuel-efficient touring.',
          thumbnailUrl: '/uploads/cars/mazda-cx5.jpg',
          steering: 'Automatic',
          gasoline: 70,
          capacity: 6,
          price: 82,
          salePrice: 74,
          avgRating: 4.6,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Kia Carnival Signature',
          brand: 'Kia',
          description:
            'Premium 8-seat family MPV with lounge-style seating, sliding doors, and first-class comfort for long group trips.',
          thumbnailUrl: '/uploads/cars/kia-carnival.jpg',
          steering: 'Automatic',
          gasoline: 80,
          capacity: 8,
          price: 105,
          salePrice: 92,
          avgRating: 4.7,
          carTypeId: typeByName.get('MPV')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Lamborghini Huracan EVO',
          brand: 'Lamborghini',
          description:
            'Exotic V10 Italian supercar delivering breathtaking acceleration, razor-sharp aerodynamics, and head-turning presence.',
          thumbnailUrl: '/uploads/cars/lamborghini-huracan.jpg',
          steering: 'Automatic',
          gasoline: 85,
          capacity: 2,
          price: 195,
          salePrice: 175,
          avgRating: 4.9,
          carTypeId: typeByName.get('Sport')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Mini Cooper S',
          brand: 'Mini',
          description:
            'Iconic British compact hatchback with go-kart agility, retro-modern cabin charm, and effortless city parking.',
          thumbnailUrl: '/uploads/cars/mini-cooper-s.jpg',
          steering: 'Automatic',
          gasoline: 60,
          capacity: 4,
          price: 78,
          salePrice: 69,
          avgRating: 4.6,
          carTypeId: typeByName.get('Hatchback')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Toyota Camry 2.5Q',
          brand: 'Toyota',
          description:
            'Refined midsize executive sedan offering whisper-quiet highway comfort, plush rear legroom, and Toyota reliability.',
          thumbnailUrl: '/uploads/cars/luxury-sedan.jpg',
          steering: 'Automatic',
          gasoline: 70,
          capacity: 4,
          price: 88,
          salePrice: 79,
          avgRating: 4.7,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Toyota Fortuner Legender',
          brand: 'Toyota',
          description:
            'Rugged 7-seat body-on-frame SUV built for coastal highways, mountain passes, and comfortable family road trips.',
          thumbnailUrl: '/uploads/cars/all-new-rush.jpg',
          steering: 'Automatic',
          gasoline: 85,
          capacity: 6,
          price: 96,
          salePrice: 86,
          avgRating: 4.6,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Honda Accord Hybrid',
          brand: 'Honda',
          description:
            'Sleek executive sedan pairing responsive hybrid efficiency with spacious cabin comfort and advanced safety tech.',
          thumbnailUrl: '/uploads/cars/honda-civic-rs.jpg',
          steering: 'Automatic',
          gasoline: 65,
          capacity: 4,
          price: 92,
          salePrice: 84,
          avgRating: 4.7,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Honda HR-V RS',
          brand: 'Honda',
          description:
            'Compact urban crossover with sporty styling, elevated driving position, and flexible cargo space for weekend getaways.',
          thumbnailUrl: '/uploads/cars/modern-suv.jpg',
          steering: 'Automatic',
          gasoline: 60,
          capacity: 4,
          price: 76,
          salePrice: 68,
          avgRating: 4.5,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'BMW X5 xDrive40i',
          brand: 'BMW',
          description:
            'Flagship luxury SUV blending smooth inline-six power, all-wheel-drive confidence, and first-class German craftsmanship.',
          thumbnailUrl: '/uploads/cars/audi-q7.jpg',
          steering: 'Automatic',
          gasoline: 85,
          capacity: 6,
          price: 140,
          salePrice: 124,
          avgRating: 4.8,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'BMW 330i M Sport',
          brand: 'BMW',
          description:
            'Dynamic sports sedan with sharp chassis balance, crisp turbocharged response, and driver-focused digital cockpit.',
          thumbnailUrl: '/uploads/cars/mercedes-c300.jpg',
          steering: 'Automatic',
          gasoline: 70,
          capacity: 4,
          price: 112,
          salePrice: 98,
          avgRating: 4.8,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Mercedes-Benz GLC 300 4MATIC',
          brand: 'Mercedes-Benz',
          description:
            'Bestselling luxury SUV featuring ambient cabin lighting, effortless ride quality, and confident all-weather traction.',
          thumbnailUrl: '/uploads/cars/modern-suv.jpg',
          steering: 'Automatic',
          gasoline: 80,
          capacity: 6,
          price: 132,
          salePrice: 118,
          avgRating: 4.8,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Mercedes-Benz E300 AMG',
          brand: 'Mercedes-Benz',
          description:
            'Executive saloon designed for business travelers and VIP transfers with serene insulation and refined AMG styling.',
          thumbnailUrl: '/uploads/cars/luxury-sedan.jpg',
          steering: 'Automatic',
          gasoline: 75,
          capacity: 4,
          price: 138,
          salePrice: 122,
          avgRating: 4.9,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 2,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Audi A6 S-Line',
          brand: 'Audi',
          description:
            'Sophisticated executive sedan featuring dual-touchscreen MMI cockpit, crisp LED matrix styling, and composed cruising.',
          thumbnailUrl: '/uploads/cars/mercedes-c300.jpg',
          steering: 'Automatic',
          gasoline: 75,
          capacity: 4,
          price: 120,
          salePrice: 105,
          avgRating: 4.7,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Audi R8 V10 Performance',
          brand: 'Audi',
          description:
            'Mid-engine naturally aspirated V10 supercar delivering blistering acceleration and everyday Quattro drivability.',
          thumbnailUrl: '/uploads/cars/sport-hypercar.jpg',
          steering: 'Automatic',
          gasoline: 85,
          capacity: 2,
          price: 185,
          salePrice: 165,
          avgRating: 4.9,
          carTypeId: typeByName.get('Sport')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Porsche Cayenne S',
          brand: 'Porsche',
          description:
            'Sports-car DNA in a spacious luxury SUV with razor-sharp handling, premium leather cabin, and effortless touring pace.',
          thumbnailUrl: '/uploads/cars/audi-q7.jpg',
          steering: 'Automatic',
          gasoline: 90,
          capacity: 6,
          price: 155,
          salePrice: 139,
          avgRating: 4.9,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
        {
          name: 'Mazda3 Hatchback Premium',
          brand: 'Mazda',
          description:
            'Sculpted compact hatchback with upscale minimalist interior, smooth steering feel, and low fuel consumption.',
          thumbnailUrl: '/uploads/cars/compact-hatchback.jpg',
          steering: 'Automatic',
          gasoline: 60,
          capacity: 4,
          price: 68,
          salePrice: 60,
          avgRating: 4.6,
          carTypeId: typeByName.get('Hatchback')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Mazda CX-8 Exclusive',
          brand: 'Mazda',
          description:
            'Three-row family SUV with Nappa leather seating, three-zone climate control, and refined long-distance comfort.',
          thumbnailUrl: '/uploads/cars/mazda-cx5.jpg',
          steering: 'Automatic',
          gasoline: 80,
          capacity: 8,
          price: 98,
          salePrice: 88,
          avgRating: 4.7,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Kia Sorento Signature',
          brand: 'Kia',
          description:
            'Feature-packed family SUV offering panoramic sunroof, modern safety suite, and comfortable seating for six.',
          thumbnailUrl: '/uploads/cars/new-mg-zs.jpg',
          steering: 'Automatic',
          gasoline: 75,
          capacity: 6,
          price: 94,
          salePrice: 84,
          avgRating: 4.6,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Kia K5 GT-Line',
          brand: 'Kia',
          description:
            'Bold fastback sedan with striking LED signature lighting, responsive turbo engine, and tech-rich cabin.',
          thumbnailUrl: '/uploads/cars/honda-civic-rs.jpg',
          steering: 'Automatic',
          gasoline: 65,
          capacity: 4,
          price: 74,
          salePrice: 66,
          avgRating: 4.5,
          carTypeId: typeByName.get('Sedan')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Ford Everest Titanium',
          brand: 'Ford',
          description:
            'Commanding 7-seat SUV engineered with strong bi-turbo torque, high ground clearance, and plush cabin refinement.',
          thumbnailUrl: '/uploads/cars/all-new-terios.jpg',
          steering: 'Automatic',
          gasoline: 85,
          capacity: 6,
          price: 96,
          salePrice: 86,
          avgRating: 4.7,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Ford Territory Sport',
          brand: 'Ford',
          description:
            'Spacious 5-seat crossover with wide dual-screen dashboard, smooth city ride, and generous rear legroom.',
          thumbnailUrl: '/uploads/cars/mazda-cx5.jpg',
          steering: 'Automatic',
          gasoline: 70,
          capacity: 4,
          price: 78,
          salePrice: 70,
          avgRating: 4.5,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Nissan Kicks e-POWER',
          brand: 'Nissan',
          description:
            'Agile electric-drive compact hatchback offering instant torque, ultra-quiet urban cruising, and effortless parking.',
          thumbnailUrl: '/uploads/cars/compact-hatchback.jpg',
          steering: 'Automatic',
          gasoline: 55,
          capacity: 4,
          price: 66,
          salePrice: 59,
          avgRating: 4.5,
          carTypeId: typeByName.get('Hatchback')!,
          locationId: 1,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Volkswagen Tiguan Elegance',
          brand: 'Volkswagen',
          description:
            'Solid German crossover combining composed autobahn stability, flexible 3-row seating, and understated styling.',
          thumbnailUrl: '/uploads/cars/vw-golf-gti.jpg',
          steering: 'Automatic',
          gasoline: 75,
          capacity: 6,
          price: 95,
          salePrice: 85,
          avgRating: 4.6,
          carTypeId: typeByName.get('SUV')!,
          locationId: 2,
          isPopular: false,
          isRecommended: true,
        },
        {
          name: 'Lamborghini Urus Performante',
          brand: 'Lamborghini',
          description:
            'Super SUV uniting twin-turbo V8 fury, carbon-fiber drama, and four-passenger luxury for unforgettable journeys.',
          thumbnailUrl: '/uploads/cars/lamborghini-huracan.jpg',
          steering: 'Automatic',
          gasoline: 90,
          capacity: 4,
          price: 190,
          salePrice: 172,
          avgRating: 4.9,
          carTypeId: typeByName.get('SUV')!,
          locationId: 1,
          isPopular: true,
          isRecommended: true,
        },
      ];

      const typeNameById = new Map(allTypes.map((t) => [t.id, t.name]));

      const buildGalleryForCar = (car: {
        id: number;
        name: string;
        thumbnailUrl: string;
        carTypeId: number;
      }) => {
        const typeName = typeNameById.get(car.carTypeId) ?? 'Sedan';
        let interiorUrl = '/uploads/cars/gallery-interior-luxury.jpg';
        let detailUrl = '/uploads/cars/gallery-dashboard.jpg';
        let detailTitle = 'Modern Cockpit & Controls';
        let detailContent = 'Driver-focused dashboard with intuitive instrumentation and climate comfort.';

        if (typeName === 'Sport' || typeName === 'Coupe') {
          interiorUrl = '/uploads/cars/gallery-interior-sport.jpg';
          detailUrl = '/uploads/cars/gallery-rear-sport.jpg';
          detailTitle = 'Aerodynamic Rear Profile';
          detailContent = 'Sculpted rear styling and performance stance inspected before every rental.';
        } else if (typeName === 'SUV' || typeName === 'MPV') {
          interiorUrl = '/uploads/cars/gallery-interior-suv.jpg';
          detailUrl = '/uploads/cars/gallery-rear-suv.jpg';
          detailTitle = 'Spacious Touring Design';
          detailContent = 'Generous cargo access and family-ready comfort for coastal and mountain trips.';
        } else if (typeName === 'Hatchback') {
          interiorUrl = '/uploads/cars/car-interior.jpg';
          detailUrl = '/uploads/cars/gallery-interior-luxury.jpg';
          detailTitle = 'Refined Urban Cabin';
          detailContent = 'Compact footprint outside with a surprisingly roomy, clean interior inside.';
        }

        return [
          {
            carId: car.id,
            imageUrl: car.thumbnailUrl,
            title: `${car.name} — Exterior Showcase`,
            content: 'Safety and comfort while driving a modern, well-maintained vehicle.',
            sortOrder: 1,
          },
          {
            carId: car.id,
            imageUrl: interiorUrl,
            title: 'Spacious & Modern Interior',
            content: 'Clean, sanitized cabin with ergonomic seating ready for every journey.',
            sortOrder: 2,
          },
          {
            carId: car.id,
            imageUrl: detailUrl,
            title: detailTitle,
            content: detailContent,
            sortOrder: 3,
          },
        ];
      };

      const carsToInsert = seedCars.filter((c) => !existingCarNames.has(c.name));
      const insertedCars =
        carsToInsert.length > 0
          ? await db.insert(schema.cars).values(carsToInsert).returning()
          : [];

      for (const car of insertedCars) {
        await db.insert(schema.carImages).values(buildGalleryForCar(car));

        await db.insert(schema.reviews).values([
          {
            carId: car.id,
            userName: 'Alex Stanton',
            userJob: 'CEO at Bukalapak',
            avatarUrl: '/images/avatar-default.png',
            content:
              'We are very happy with the service from Morent. Low prices and a wide variety of cars with great facilities and friendly service.',
            rating: 5,
          },
          {
            carId: car.id,
            userName: 'Skylar Dias',
            userJob: 'CEO at Amazon',
            avatarUrl: '/images/avatar-default.png',
            content:
              'Very smooth pickup and dropoff process. The car was spotless and drove like new throughout our trip.',
            rating: 4,
          },
        ]);
      }

      // Backfill brand for existing seeded cars still using default 'Other'
      const brandByCarName = new Map(seedCars.map((c) => [c.name, c.brand]));
      const allCarsNow = await db.select().from(schema.cars);
      for (const car of allCarsNow) {
        const expectedBrand = brandByCarName.get(car.name);
        if (expectedBrand && car.brand === 'Other') {
          await db
            .update(schema.cars)
            .set({ brand: expectedBrand })
            .where(eq(schema.cars.id, car.id));
        }
      }

      // Upgrade galleries for existing cars that still have duplicate thumbnail images
      for (const car of allCarsNow) {
        const imgs = await db
          .select()
          .from(schema.carImages)
          .where(eq(schema.carImages.carId, car.id));
        const uniqueUrls = new Set(imgs.map((img) => img.imageUrl));
        if (imgs.length < 3 || uniqueUrls.size < imgs.length) {
          await db.delete(schema.carImages).where(eq(schema.carImages.carId, car.id));
          await db.insert(schema.carImages).values(buildGalleryForCar(car));
        }
      }

    // 4. Coupons
    const couponData = [
      { code: 'MORENT10', type: 'percent' as const, amount: 10, quantity: 100, isActive: true },
      { code: 'SAVE20', type: 'fixed' as const, amount: 20, quantity: 50, isActive: true },
    ];
    for (const coupon of couponData) {
      await db
        .insert(schema.coupons)
        .values(coupon)
        .onConflictDoNothing({ target: schema.coupons.code });
    }

    // 4b. Rental Add-ons
    const addonData = [
      {
        code: 'child_seat',
        name: 'Ghế trẻ em',
        description: 'Ghế ngồi an toàn tiêu chuẩn cho trẻ em.',
        pricePerDay: 5,
        isActive: true,
      },
      {
        code: 'extended_insurance',
        name: 'Bảo hiểm mở rộng',
        description: 'Bảo hiểm toàn diện giảm thiểu rủi ro va chạm và hư hỏng.',
        pricePerDay: 12,
        isActive: true,
      },
      {
        code: 'gps',
        name: 'GPS dẫn đường',
        description: 'Thiết bị định vị GPS ngoại tuyến hỗ trợ dẫn đường chính xác.',
        pricePerDay: 4,
        isActive: true,
      },
      {
        code: 'door_delivery',
        name: 'Giao xe tận nơi',
        description: 'Giao và nhận xe tận địa chỉ khách hàng yêu cầu.',
        pricePerDay: 15,
        isActive: true,
      },
    ];
    for (const addon of addonData) {
      await db
        .insert(schema.addons)
        .values(addon)
        .onConflictDoNothing({ target: schema.addons.code });
    }

    // 5. Sole admin account (admin@admin.com) & Demo user
    const adminEmail = 'admin@admin.com';

    // Ensure no other account holds the admin role
    await db
      .update(schema.users)
      .set({ role: 'user' })
      .where(ne(schema.users.email, adminEmail));

    const [existingAdmin] = await db
      .select({ id: schema.users.id, role: schema.users.role })
      .from(schema.users)
      .where(eq(schema.users.email, adminEmail))
      .limit(1);

    if (existingAdmin) {
      if (existingAdmin.role !== 'admin') {
        await db
          .update(schema.users)
          .set({ role: 'admin' })
          .where(eq(schema.users.id, existingAdmin.id));
      }
    } else {
      const adminPasswordHash = await bcrypt.hash('Admin@1234', 12);
      await db.insert(schema.users).values({
        email: adminEmail,
        passwordHash: adminPasswordHash,
        fullName: 'Administrator',
        phone: '0900000000',
        role: 'admin',
      });
    }

    const demoEmail = 'demo@morent.com';
    const [existingDemo] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, demoEmail))
      .limit(1);

    if (!existingDemo) {
      const passwordHash = await bcrypt.hash('Demo@1234', 12);
      await db.insert(schema.users).values({
        email: demoEmail,
        passwordHash,
        fullName: 'Demo User',
        phone: '0901234567',
        role: 'user',
      });
    }

    console.log('Database seeded successfully.');
  } finally {
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
