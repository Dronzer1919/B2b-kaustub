// Fills an empty database with the sample data the frontend mock uses (../../data).
import { resolve } from 'node:path';
import { USER_COLUMNS, User } from '../auth/auth.guard.js';
import { buildProducts, loadData } from '../../data/catalogue.mjs';
import { hashPassword } from '../auth/passwords.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { Cache } from '../common/cache.js';
import { config } from '../config.js';
import { MessagesService } from '../trade/messages.service.js';
import { OrdersService } from '../trade/orders.service.js';
import { RfqsService } from '../trade/rfqs.service.js';
import { Db } from './db.js';

if (config.production) throw new Error('Sample data is not for production.');

const source = loadData(resolve(import.meta.dirname, '../../data'));
const products = buildProducts(source, process.env['DEMO_PRICES'] !== 'false');
const home = source.home;

const db = new Db();
await db.onModuleInit();
if (await db.one('SELECT 1 FROM suppliers LIMIT 1')) {
  console.log('The database already has data. Nothing was changed.');
  await db.onModuleDestroy();
  process.exit(0);
}

const json = JSON.stringify;
await db.transaction(async (tx) => {
  for (const s of source.suppliers)
    await tx.query(
      `INSERT INTO suppliers (id, category, country, verified, rating, ships_to, doc)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [s.id, s.category, s.country, s.verified, s.rating, s.shipsTo, json(s)],
    );
  for (const u of source.users)
    await tx.query(
      `INSERT INTO users (id, email, password_hash, name, company, role, supplier_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [u.id, u.email, await hashPassword(u.password), u.name, u.company, u.role, u.supplierId ?? null],
    );

  // Rows go in batches, which is far quicker than one at a time.
  const columns = [
    'id', 'position', 'supplier_id', 'owner_id', 'name', 'headline', 'category', 'subcategory',
    'art', 'unit', 'currency', 'price', 'moq', 'lead_time_days', 'units_sold', 'reviews',
    'discount_percent', 'sample_price', 'tiers', 'attributes', 'description',
  ];
  for (let start = 0; start < products.length; start += 500) {
    const values: unknown[] = [];
    const rows = products.slice(start, start + 500).map((p: any, offset: number) => {
      const row = [
        p.id, start + offset + 1, p.supplierId, p.ownerId, p.name, p.headline ?? null, p.category,
        p.subcategory ?? null, p.art ?? null, p.unit, p.currency, p.price, p.moq, p.leadTimeDays,
        p.unitsSold, p.reviews, p.discountPercent, p.samplePrice, json(p.tiers),
        json(p.attributes ?? []), p.description,
      ];
      return `(${row.map((v) => `$${values.push(v)}`).join(', ')})`;
    });
    await tx.query(`INSERT INTO products (${columns.join(', ')}) VALUES ${rows.join(', ')}`, values);
  }

  for (const r of source.reviews)
    await tx.query('INSERT INTO reviews (author, rating, comment) VALUES ($1, $2, $3)', [
      r.author, r.rating, r.comment,
    ]);

  const settings = {
    shipping: source.shipping,
    images: source.images,
    home: {
      banners: home.banners,
      categories: source.categories,
      hotSearches: home.hotSearches,
      valueProps: home.valueProps,
    },
  };
  for (const [key, value] of Object.entries(settings))
    await tx.query('INSERT INTO settings (key, value) VALUES ($1, $2)', [key, json(value)]);
  // New ids start well above the seeded ones.
  await tx.query(`SELECT setval('ids', ${products.length + 1000})`);
});
await db.query('ANALYZE');

// The demo buyer starts with some requests, orders and a conversation, made like real ones.
const cache = new Cache();
const catalog = new CatalogService(db, cache);
const orders = new OrdersService(db, catalog);
const rfqs = new RfqsService(db, catalog, orders);
const messages = new MessagesService(db, catalog);
const buyer = await db.one<User>(`SELECT ${USER_COLUMNS} FROM users WHERE role = 'buyer'`);
const { trade } = source;

for (const request of [trade.sourcing, ...trade.requests]) await rfqs.create(buyer!, request);
for (const sample of [...trade.orders].reverse()) {
  const [order] = await orders.checkout(buyer!, {
    destination: sample.destination,
    shippingMethod: 'air',
    lines: sample.lines,
    address: { company: buyer!.company, contact: buyer!.name, line1: '1 Sample Street', city: 'Pune', postalCode: '411001' },
  });
  if (!config.demo || sample.status === 'pending_payment') continue;
  const paid = await orders.act(buyer!, order.id, { action: 'pay' });
  if (sample.status === 'completed' && paid.status === 'shipped')
    await orders.act(buyer!, order.id, { action: 'receive' });
}
for (const talk of trade.conversations)
  await messages.send(buyer!, {
    supplierId: talk.supplierId,
    productId: talk.productId,
    text: talk.messages[0].text,
  });
cache.onModuleDestroy();
console.log(`Seeded ${products.length} products and ${source.suppliers.length} suppliers.`);
await db.onModuleDestroy();
