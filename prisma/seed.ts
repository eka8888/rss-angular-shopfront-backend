import { PrismaClient } from '@prisma/client';
import { env } from '../src/config/env.js';

const prisma = new PrismaClient();

interface CategorySeed {
  key: string;
  name: string;
  slug: string;
  imageUrl: string;
}

interface ProductSeed {
  key: string;
  name: string;
  description: string;
  price: string;
  categoryKey: string;
  imageUrl: string;
  detailedImageUrl: string;
}

function categoryImage(key: string): string {
  return `https://picsum.photos/seed/${key}/800/500`;
}

function productImages(key: string): { imageUrl: string; detailedImageUrl: string } {
  return {
    imageUrl: `https://picsum.photos/seed/${key}/640/480`,
    detailedImageUrl: `https://picsum.photos/seed/${key}-detail/1000/750`,
  };
}

const categories: CategorySeed[] = [
  { key: 'tableware', name: 'Tableware', slug: 'tableware', imageUrl: categoryImage('tableware') },
  {
    key: 'kitchenware',
    name: 'Kitchenware',
    slug: 'kitchenware',
    imageUrl: categoryImage('kitchenware'),
  },
  {
    key: 'home-decor',
    name: 'Home Decor',
    slug: 'home-decor',
    imageUrl: categoryImage('home-decor'),
  },
  { key: 'lighting', name: 'Lighting', slug: 'lighting', imageUrl: categoryImage('lighting') },
  { key: 'textiles', name: 'Textiles', slug: 'textiles', imageUrl: categoryImage('textiles') },
  {
    key: 'outdoor-garden',
    name: 'Outdoor & Garden',
    slug: 'outdoor-garden',
    imageUrl: categoryImage('outdoor-garden'),
  },
];

const products: ProductSeed[] = [
  {
    key: 'ceramic-mug-white',
    name: 'Handmade Ceramic Mug',
    description:
      'A hand-thrown ceramic mug with a matte glaze finish, microwave and dishwasher safe.',
    price: '18.99',
    categoryKey: 'tableware',
    ...productImages('ceramic-mug-white'),
  },
  {
    key: 'stoneware-dinner-plate-set',
    name: 'Stoneware Dinner Plate (Set of 4)',
    description:
      'Rustic stoneware dinner plates in a warm oatmeal glaze, set of four 10-inch plates.',
    price: '64.00',
    categoryKey: 'tableware',
    ...productImages('stoneware-dinner-plate-set'),
  },
  {
    key: 'porcelain-serving-bowl',
    name: 'Porcelain Serving Bowl',
    description:
      'Large porcelain serving bowl with a fluted rim, ideal for salads and side dishes.',
    price: '34.50',
    categoryKey: 'tableware',
    ...productImages('porcelain-serving-bowl'),
  },
  {
    key: 'walnut-cheese-board',
    name: 'Walnut Wood Cheese Board',
    description: 'Solid walnut cheese board with a built-in juice groove and brass handle.',
    price: '45.00',
    categoryKey: 'tableware',
    ...productImages('walnut-cheese-board'),
  },
  {
    key: 'cast-iron-skillet-10in',
    name: 'Pre-Seasoned Cast Iron Skillet 10"',
    description:
      'Classic 10-inch cast iron skillet, pre-seasoned and ready for stovetop or oven use.',
    price: '39.99',
    categoryKey: 'kitchenware',
    ...productImages('cast-iron-skillet-10in'),
  },
  {
    key: 'stainless-mixing-bowl-set',
    name: 'Stainless Steel Mixing Bowl Set',
    description: 'Set of 3 nesting stainless steel mixing bowls with non-slip silicone bases.',
    price: '29.95',
    categoryKey: 'kitchenware',
    ...productImages('stainless-mixing-bowl-set'),
  },
  {
    key: 'bamboo-cutting-board',
    name: 'Bamboo Cutting Board',
    description: 'Durable end-grain bamboo cutting board, gentle on knife edges.',
    price: '22.00',
    categoryKey: 'kitchenware',
    ...productImages('bamboo-cutting-board'),
  },
  {
    key: 'glass-french-press',
    name: 'Glass French Press 34oz',
    description: '34oz borosilicate glass French press with a stainless steel mesh filter.',
    price: '27.50',
    categoryKey: 'kitchenware',
    ...productImages('glass-french-press'),
  },
  {
    key: 'linen-throw-pillow-cover',
    name: 'Linen Throw Pillow Cover',
    description: '100% washed linen pillow cover in natural flax, 18x18 inch, insert not included.',
    price: '24.00',
    categoryKey: 'home-decor',
    ...productImages('linen-throw-pillow-cover'),
  },
  {
    key: 'handwoven-wall-basket-set',
    name: 'Handwoven Wall Basket Set (3-Piece)',
    description: 'Set of three handwoven seagrass baskets for decorative wall arrangements.',
    price: '52.00',
    categoryKey: 'home-decor',
    ...productImages('handwoven-wall-basket-set'),
  },
  {
    key: 'ceramic-vase-tall',
    name: 'Tall Ceramic Vase',
    description: 'Minimalist tall ceramic vase in a matte terracotta finish, 14 inches high.',
    price: '38.00',
    categoryKey: 'home-decor',
    ...productImages('ceramic-vase-tall'),
  },
  {
    key: 'rattan-pendant-light',
    name: 'Rattan Pendant Light Shade',
    description: 'Handwoven rattan pendant shade, brings warm diffused light to any room.',
    price: '76.00',
    categoryKey: 'lighting',
    ...productImages('rattan-pendant-light'),
  },
  {
    key: 'brass-table-lamp',
    name: 'Brass Table Lamp',
    description: 'Antique brass-finish table lamp with a linen drum shade.',
    price: '89.00',
    categoryKey: 'lighting',
    ...productImages('brass-table-lamp'),
  },
  {
    key: 'led-string-lights-warm',
    name: 'Warm White LED String Lights',
    description: '33ft warm white LED string lights, indoor/outdoor rated, 100 bulbs.',
    price: '19.99',
    categoryKey: 'lighting',
    ...productImages('led-string-lights-warm'),
  },
  {
    key: 'waffle-knit-throw-blanket',
    name: 'Waffle Knit Throw Blanket',
    description: 'Soft cotton waffle-knit throw blanket, 50x60 inches, machine washable.',
    price: '42.00',
    categoryKey: 'textiles',
    ...productImages('waffle-knit-throw-blanket'),
  },
  {
    key: 'organic-cotton-bath-towel-set',
    name: 'Organic Cotton Bath Towel Set',
    description: 'Set of two 100% organic cotton bath towels, extra absorbent and quick-drying.',
    price: '36.50',
    categoryKey: 'textiles',
    ...productImages('organic-cotton-bath-towel-set'),
  },
  {
    key: 'linen-duvet-cover-queen',
    name: 'Linen Duvet Cover, Queen',
    description: 'Stonewashed linen duvet cover in soft sage, queen size, button closure.',
    price: '129.00',
    categoryKey: 'textiles',
    ...productImages('linen-duvet-cover-queen'),
  },
  {
    key: 'terracotta-planter-medium',
    name: 'Terracotta Planter, Medium',
    description: 'Classic terracotta planter with drainage hole, 8-inch diameter.',
    price: '16.50',
    categoryKey: 'outdoor-garden',
    ...productImages('terracotta-planter-medium'),
  },
  {
    key: 'outdoor-teak-side-table',
    name: 'Teak Outdoor Side Table',
    description: 'Weather-resistant solid teak side table for patio or garden use.',
    price: '98.00',
    categoryKey: 'outdoor-garden',
    ...productImages('outdoor-teak-side-table'),
  },
  {
    key: 'braided-jute-doormat',
    name: 'Braided Jute Doormat',
    description: 'Natural braided jute doormat, 18x30 inches, durable and eco-friendly.',
    price: '28.00',
    categoryKey: 'outdoor-garden',
    ...productImages('braided-jute-doormat'),
  },
];

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Refusing to seed: NODE_ENV=production. This script writes placeholder development ' +
        'catalog data and must only run against a development or test database.',
    );
  }

  const categoryIdByKey = new Map<string, string>();

  for (const category of categories) {
    const record = await prisma.category.upsert({
      where: { key: category.key },
      create: {
        key: category.key,
        name: category.name,
        slug: category.slug,
        imageUrl: category.imageUrl,
      },
      update: {
        name: category.name,
        slug: category.slug,
        imageUrl: category.imageUrl,
      },
    });
    categoryIdByKey.set(category.key, record.id);
  }

  for (const product of products) {
    const categoryId = categoryIdByKey.get(product.categoryKey);
    if (!categoryId) {
      throw new Error(
        `Seed error: no category found for key "${product.categoryKey}" (product "${product.key}")`,
      );
    }

    await prisma.product.upsert({
      where: { key: product.key },
      create: {
        key: product.key,
        name: product.name,
        description: product.description,
        price: product.price,
        categoryId,
        imageUrl: product.imageUrl,
        detailedImageUrl: product.detailedImageUrl,
      },
      update: {
        name: product.name,
        description: product.description,
        price: product.price,
        categoryId,
        imageUrl: product.imageUrl,
        detailedImageUrl: product.detailedImageUrl,
      },
    });
  }

  console.log(`Seeded ${categories.length} categories and ${products.length} products.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
