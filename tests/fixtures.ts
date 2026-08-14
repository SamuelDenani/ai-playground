import type { Product } from '../src/domain/types.js';

export const coffee: Product = {
  sku: 'FOOD-COFFEE',
  name: 'Coffee beans 1kg',
  unitPriceCents: 4500,
  category: 'food',
};

export const novel: Product = {
  sku: 'BOOK-NOVEL',
  name: 'A novel',
  unitPriceCents: 3200,
  category: 'book',
};

export const headphones: Product = {
  sku: 'ELEC-HEADPHONES',
  name: 'Headphones',
  unitPriceCents: 29900,
  category: 'electronics',
};

export const tshirt: Product = {
  sku: 'CLOTH-TSHIRT',
  name: 'T-shirt',
  unitPriceCents: 8900,
  category: 'clothing',
};

export const consulting: Product = {
  sku: 'SVC-CONSULTING',
  name: 'One hour of consulting',
  unitPriceCents: 50000,
  category: 'service',
};
