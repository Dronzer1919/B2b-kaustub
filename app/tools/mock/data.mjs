// Loads the example data and builds the product catalogue from it.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (name) =>
  JSON.parse(readFileSync(resolve(process.cwd(), `contract/mock/${name}.json`), 'utf8'));

const data = Object.fromEntries(
  [
    'settings',
    'users',
    'products',
    'suppliers',
    'categories',
    'home',
    'reviews',
    'shipping',
    'trade',
  ].map((name) => [name, read(name)]),
);

/** A fresh, changeable copy for one mock instance. */
export const loadData = () => structuredClone(data);

export const round = (value) => Math.round(value * 100) / 100;

export const tiersFor = (price, moq) => [
  { minQty: moq, unitPrice: price },
  { minQty: moq * 5, unitPrice: round(price * 0.96) },
  { minQty: moq * 20, unitPrice: round(price * 0.91) },
];

export const offerFrom = (supplier) => ({
  supplierId: supplier.id,
  supplierName: supplier.name,
  supplierCountry: supplier.country,
  verified: supplier.verified,
  supplierYears: supplier.years,
  rating: supplier.rating,
  shipsTo: supplier.shipsTo,
});

/** Up to three pictures of one kind of product, whichever files exist. */
export const imagesFor = (art) =>
  [art, `${art}-2`, `${art}-3`].filter(
    (key, index) => !index || existsSync(resolve(process.cwd(), `public/img/${key}.jpg`)),
  );

/**
 * `demo` gives listings believable prices and minimum orders for people to look at. Tests use the
 * default, where both follow from the product number and so can be asserted.
 */
export function buildProducts({ settings, products: templates, suppliers, users }, demo) {
  const byCategory = (category) => suppliers.filter((s) => s.category === category);
  const owner = new Map(users.filter((u) => u.supplierId).map((u) => [u.supplierId, u.id]));

  return Array.from({ length: settings.count }, (_, index) => {
    const n = index + 1;
    const template = templates[index % templates.length];
    const turn = Math.floor(index / templates.length);
    const item = template.items[turn % template.items.length];
    const candidates = byCategory(template.category);
    const supplier = candidates[turn % candidates.length];
    const { demoPrice, demoMoq, ...listing } = item;
    // Repeats of one type differ a little in price.
    const price = demo ? round(demoPrice * (1 + (Math.floor(turn / 36) % 7) * 0.03)) : n + 10;
    const moq = demo ? demoMoq : (index % 5) * 10 + 10;
    return {
      id: `p-${n}`,
      name: `Product ${n}`,
      category: template.category,
      price,
      minPrice: tiersFor(price, moq).at(-1).unitPrice,
      currency: settings.currency,
      moq,
      ...listing,
      unitsSold: ((n * 137) % 4800) + 40,
      reviews: ((n * 31) % 220) + 3,
      discountPercent: n % 4 === 1 ? 5 + (n % 3) * 5 : 0,
      samplePrice: round(price * 1.3),
      tiers: tiersFor(price, moq),
      ...offerFrom(supplier),
      leadTimeDays: (index % 14) + 1,
      ownerId: owner.get(supplier.id) ?? null,
      photo: null,
    };
  });
}
