import { Injectable } from '@nestjs/common';
import { User } from '../auth/auth.guard.js';
import { Cache } from '../common/cache.js';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { Body, number, round, text } from '../common/input.js';
import { Db } from '../db/db.js';
import { readImages, readPriceBreaks } from './product-input.js';
import { newSupplierDoc, readSupplier } from './supplier-input.js';

export interface Tier {
  minQty: number;
  unitPrice: number;
}

export interface Product {
  id: string;
  name: string;
  headline?: string;
  category: string;
  art?: string;
  unit: string;
  currency: string;
  price: number;
  moq: number;
  leadTimeDays: number;
  samplePrice: number;
  tiers: Tier[];
  supplierId: string;
  supplierName: string;
  shipsTo: string[];
  ownerId: string | null;
  photo: string | null;
  [key: string]: unknown;
}

export const tiersFor = (price: number, moq: number): Tier[] => [
  { minQty: moq, unitPrice: price },
  { minQty: moq * 5, unitPrice: round(price * 0.96) },
  { minQty: moq * 20, unitPrice: round(price * 0.91) },
];

const SUMMARY = `p.id, p.name, p.headline, p.category, p.subcategory, p.art, p.unit, p.currency,
  p.price::float8 AS price, (p.tiers->-1->>'unitPrice')::float8 AS "minPrice", p.moq,
  p.lead_time_days AS "leadTimeDays", p.units_sold AS "unitsSold", p.reviews,
  p.discount_percent AS "discountPercent", p.sample_price::float8 AS "samplePrice",
  p.supplier_id AS "supplierId", s.doc->>'name' AS "supplierName", s.country AS "supplierCountry",
  s.verified, (s.doc->>'years')::int AS "supplierYears", s.rating, s.ships_to AS "shipsTo"`;
const DETAIL = `${SUMMARY}, p.tiers, p.attributes, p.description, p.photo, p.images, p.owner_id AS "ownerId"`;
const FROM = 'FROM products p JOIN suppliers s ON s.id = p.supplier_id';

const ORDER: Record<string, string> = {
  priceAsc: 'p.price, p.position',
  priceDesc: 'p.price DESC, p.position',
  leadTime: 'p.lead_time_days, p.position',
  rating: 's.rating DESC, p.position',
  popular: 'p.units_sold DESC, p.position',
};

const SUPPLIER = `s.doc || jsonb_build_object('verified', s.verified,
  'productCount', (SELECT count(*) FROM products p WHERE p.supplier_id = s.id)) AS supplier`;

/** Columns that are NULL are left out of the JSON, as the contract has them optional. */
const clean = <T>(row: any): T => {
  for (const key of ['headline', 'subcategory', 'art']) if (row[key] === null) delete row[key];
  return row as T;
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class CatalogService {
  constructor(
    private readonly db: Db,
    private readonly cache: Cache,
  ) {}

  list(query: Record<string, string | undefined>) {
    return this.cache.remember(`list:${JSON.stringify(query)}`, 30, () => this.search(query));
  }

  private async search(query: Record<string, string | undefined>) {
    const params: unknown[] = [];
    const where: string[] = [];
    // Values only ever travel as parameters.
    const add = (value: unknown, condition: (p: string) => string) => {
      params.push(value);
      where.push(condition(`$${params.length}`));
    };
    const value = (key: string) => (typeof query[key] === 'string' ? query[key]!.trim() : '');

    if (value('q'))
      add(`%${escapeLike(value('q'))}%`, (p) => `(p.name ILIKE ${p} OR p.headline ILIKE ${p})`);
    if (value('category')) add(value('category'), (p) => `p.category = ${p}`);
    if (value('subcategory')) add(value('subcategory'), (p) => `p.subcategory = ${p}`);
    if (value('country')) add(value('country'), (p) => `s.country = ${p}`);
    if (value('shipsTo')) add(value('shipsTo'), (p) => `${p} = ANY (s.ships_to)`);
    if (value('supplierId')) add(value('supplierId'), (p) => `p.supplier_id = ${p}`);
    if (value('verified') === 'true') where.push('s.verified');
    if (Number(value('maxMoq')) > 0) add(Math.floor(Number(value('maxMoq'))), (p) => `p.moq <= ${p}`);
    if (Number(value('maxPrice')) > 0) add(Number(value('maxPrice')), (p) => `p.price <= ${p}`);

    const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const start = Math.max(0, Math.floor(Number(value('cursor'))) || 0);
    const limit = Math.min(Math.max(1, Math.floor(Number(value('limit'))) || 100), 200);
    const [count, items] = await Promise.all([
      this.db.one<{ total: number }>(`SELECT count(*)::int AS total ${FROM} ${filter}`, params),
      this.db.query(
        `SELECT ${SUMMARY} ${FROM} ${filter} ORDER BY ${ORDER[value('sort')] ?? 'p.position'}
         LIMIT ${limit} OFFSET ${start}`,
        params,
      ),
    ]);
    const total = count!.total;
    return {
      items: items.map((row) => clean(row)),
      nextCursor: start + limit < total ? String(start + limit) : null,
      total,
    };
  }

  async find(id: string, on: { query: Db['query'] } = this.db): Promise<Product | undefined> {
    const [row] = await on.query(`SELECT ${DETAIL} ${FROM} WHERE p.id = $1`, [id]);
    return row ? clean<Product>(row) : undefined;
  }

  async detail(id: string) {
    const product = await this.find(id);
    if (!product) throw notFound('Product not found.');
    // Reviews without a product are the sample ones every listing shows.
    const reviewList = await this.db.query(
      `SELECT author, rating, comment FROM reviews WHERE product_id = $1 OR product_id IS NULL
       ORDER BY product_id NULLS LAST, id DESC LIMIT 20`,
      [id],
    );
    const stored = await this.db.one<{ value: Record<string, string[]> }>(
      `SELECT value FROM settings WHERE key = 'images'`,
    );
    const uploaded = product['images'] as string[];
    const images = uploaded.length
      ? uploaded
      : product.photo
      ? [product.photo]
      : product.art
        ? (stored?.value[product.art] ?? [product.art])
        : [];
    return { ...product, images, reviewList };
  }

  home() {
    return this.cache.remember('home', 60, async () => {
      const content = await this.db.one<{ value: any }>(
        `SELECT value FROM settings WHERE key = 'home'`,
      );
      const kinds = (await this.db.query(`SELECT ${SUMMARY} ${FROM} ORDER BY p.position LIMIT 96`))
        .map((row) => clean<any>(row));
      const unique = [...new Map(kinds.map((p) => [p.headline, p])).values()];
      const makers = await this.db.query(
        `SELECT ${SUPPLIER} FROM suppliers s WHERE s.verified ORDER BY s.rating DESC LIMIT 4`,
      );
      const suppliers = await Promise.all(
        makers.map(async ({ supplier }) => ({
          supplier: withoutCategory(supplier),
          products: (
            await this.db.query(
              `SELECT * FROM (SELECT DISTINCT ON (p.art) ${SUMMARY}, p.position ${FROM}
                 WHERE p.supplier_id = $1 ORDER BY p.art, p.position) kinds
               ORDER BY position LIMIT 3`,
              [supplier.id],
            )
          ).map(({ position, ...row }) => clean(row)),
        })),
      );
      return {
        ...content!.value,
        deals: unique.filter((p) => p.discountPercent).slice(0, 8),
        recommended: [...unique].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 12),
        suppliers,
      };
    });
  }

  async suppliers(query: Record<string, string | undefined>) {
    const value = (key: string) => (typeof query[key] === 'string' ? query[key]!.trim() : '');
    const params: unknown[] = [];
    const where: string[] = [`s.status = 'approved'`];
    if (value('q')) {
      params.push(`%${escapeLike(value('q'))}%`);
      where.push(`concat_ws(' ', s.doc->>'name', s.country,
        (SELECT string_agg(c, ' ') FROM jsonb_array_elements_text(s.doc->'capabilities') c))
        ILIKE $${params.length}`);
    }
    if (value('verified') === 'true') where.push('s.verified');
    const filter = `WHERE ${where.join(' AND ')}`;
    const start = Math.max(0, Math.floor(Number(value('cursor'))) || 0);
    const limit = Math.min(Math.max(1, Math.floor(Number(value('limit'))) || 20), 200);
    // Added suppliers carry createdAt and come first; the seeded ones follow in id order.
    const [count, rows] = await Promise.all([
      this.db.one<{ total: number }>(`SELECT count(*)::int AS total FROM suppliers s ${filter}`, params),
      this.db.query(
        `SELECT ${SUPPLIER} FROM suppliers s ${filter}
         ORDER BY s.doc->>'createdAt' DESC NULLS LAST, length(s.id), s.id
         LIMIT ${limit} OFFSET ${start}`,
        params,
      ),
    ]);
    const total = count!.total;
    return {
      items: rows.map((row) => withoutCategory(row.supplier)),
      nextCursor: start + limit < total ? String(start + limit) : null,
      total,
    };
  }

  async createSupplier(user: User, body: Body) {
    if (user.role !== 'admin') throw forbidden('Only administrators can add manufacturers.');

    const { input, fields } = readSupplier(body);
    const { name, category, country, shipsTo } = input;
    if (
      !fields['name'] &&
      (await this.db.one(`SELECT 1 FROM suppliers WHERE lower(doc->>'name') = lower($1)`, [name]))
    )
      fields['name'] = 'A manufacturer with this name already exists.';
    if (Object.keys(fields).length) throw invalid('Check the highlighted fields.', fields);

    const id = await this.db.id('s');
    const doc = newSupplierDoc(id, input);
    await this.db.query(
      `INSERT INTO suppliers (id, category, country, verified, rating, ships_to, doc)
       VALUES ($1, $2, $3, false, 0, $4, $5)`,
      [id, category, country, shipsTo, JSON.stringify(doc)],
    );
    await this.cache.clear();
    return this.supplier(id);
  }

  async supplier(id: string) {
    const row = await this.db.one(`SELECT ${SUPPLIER} FROM suppliers s WHERE s.id = $1 AND s.status = 'approved'`,
      [id]);
    if (!row) throw notFound('Supplier not found.');
    return withoutCategory(row.supplier);
  }

  /** What the edit form shows. Pending manufacturers included. */
  async supplierDetails(user: User, id: string) {
    if (user.role !== 'admin' && !(user.role === 'supplier' && user.supplierId === id))
      throw forbidden('You can only edit your own company.');
    const row = await this.db.one<{ doc: any; category: string }>(
      'SELECT doc, category FROM suppliers WHERE id = $1',
      [id],
    );
    if (!row) throw notFound('Supplier not found.');
    const keys = [
      'name', 'country', 'city', 'about', 'employees', 'shipsTo', 'years', 'factorySize',
      'capabilities', 'certifications',
    ];
    return {
      ...Object.fromEntries(keys.map((key) => [key, row.doc[key]])),
      category: row.category,
    };
  }

  async updateSupplier(user: User, id: string, body: Body) {
    const before: any = await this.supplierDetails(user, id);
    const { input, fields } = readSupplier(body);
    if (
      !fields['name'] &&
      (await this.db.one(
        `SELECT 1 FROM suppliers WHERE lower(doc->>'name') = lower($1) AND id <> $2`,
        [input.name, id],
      ))
    )
      fields['name'] = 'A manufacturer with this name already exists.';
    if (Object.keys(fields).length) throw invalid('Check the highlighted fields.', fields);

    // The badge was given to a name and country, so a manufacturer's own change removes it.
    const unverify =
      user.role !== 'admin' && (input.name !== before.name || input.country !== before.country);
    await this.db.transaction(async (tx) => {
      await tx.query(
        `UPDATE suppliers SET category = $2, country = $3, ships_to = $4, doc = doc || $5::jsonb,
           verified = verified AND NOT $6
         WHERE id = $1`,
        [id, input.category, input.country, input.shipsTo, JSON.stringify(input), unverify],
      );
      await tx.query('UPDATE users SET company = $2 WHERE supplier_id = $1', [id, input.name]);
    });
    await this.cache.clear();
    return this.supplierDetails(user, id);
  }

  async verify(user: User, id: string, body: Body) {
    if (user.role !== 'admin') throw forbidden('Only administrators can verify.');
    await this.db.query('UPDATE suppliers SET verified = $2 WHERE id = $1', [
      id,
      body?.['verified'] === true,
    ]);
    await this.cache.clear();
    return this.supplier(id);
  }

  async save(user: User, id: string | null, body: Body) {
    const admin = user.role === 'admin';
    if (!admin && (user.role !== 'supplier' || !user.supplierId))
      throw forbidden('Only supplier and administrator accounts can manage products.');
    const approved = `SELECT 1 FROM suppliers WHERE id = $1 AND status = 'approved'`;
    if (!admin && !(await this.db.one(approved, [user.supplierId])))
      throw forbidden('Your registration is waiting for approval.');
    const existing = id ? await this.find(id) : undefined;
    if (id && !existing) throw notFound('Product not found.');
    if (existing && !admin && existing.supplierId !== user.supplierId)
      throw forbidden('You can only edit your own products.');
    // A product never moves between manufacturers. Only a new one from an administrator picks one.
    const supplierId = existing?.supplierId ?? (admin ? text(body, 'supplierId', 40) : user.supplierId!);

    const fields: Record<string, string> = {};
    const read = (key: string, min: number, max: number) => {
      const value = text(body, key, max + 1);
      if (value.length < min || value.length > max) fields[key] = `Use ${min} to ${max} characters.`;
      return value;
    };
    const name = read('name', 3, 80);
    const description = read('description', 1, 500);
    const unit = read('unit', 1, 20);
    const category = text(body, 'category', 20);
    const price = number(body, 'price');
    const moq = number(body, 'moq');
    const lead = number(body, 'leadTimeDays');
    const currency = text(body, 'currency', 3);
    const { images, problem: imageProblem } = readImages(body);
    const photo = images[0] ?? null;
    const { breaks, problem: priceProblem } = readPriceBreaks(body, price, moq);
    if (!['electronics', 'grocery'].includes(category)) fields['category'] = 'Choose a category.';
    if (!(price >= 0.01 && price < 1e9)) fields['price'] = 'Price must be at least 0.01.';
    if (!/^[A-Z]{3}$/.test(currency)) fields['currency'] = 'Use a 3-letter code.';
    if (!Number.isInteger(moq) || moq < 1 || moq > 1e6) fields['moq'] = 'MOQ must be 1 or more.';
    if (!Number.isInteger(lead) || lead < 0 || lead > 3650)
      fields['leadTimeDays'] = 'Lead time must be 0 or more.';
    if (imageProblem) fields['images'] = imageProblem;
    if (priceProblem && !fields['price'] && !fields['moq']) fields['priceBreaks'] = priceProblem;
    if (!existing && admin && !(await this.db.one(approved, [supplierId])))
      fields['supplierId'] = 'Choose a manufacturer.';
    if (
      !fields['name'] &&
      (await this.db.one('SELECT 1 FROM products WHERE name = $1 AND id <> $2', [name, id ?? '']))
    )
      fields['name'] = 'A product with this name already exists.';
    if (Object.keys(fields).length) throw invalid('Check the highlighted fields.', fields);

    const values = [
      name, category, description, price, currency, moq, unit, lead, photo,
      round(price * 1.3),
      JSON.stringify(breaks ? [{ minQty: moq, unitPrice: price }, ...breaks] : tiersFor(price, moq)),
      JSON.stringify(images),
    ];
    const productId = id ?? (await this.db.id('p'));
    if (existing) {
      await this.db.query(
        `UPDATE products SET name = $1, category = $2, description = $3, price = $4,
           currency = $5, moq = $6, unit = $7, lead_time_days = $8, photo = $9, sample_price = $10,
           tiers = $11, images = $12, headline = CASE WHEN name = $1 THEN headline END
         WHERE id = $13`,
        [...values, productId],
      );
    } else {
      // The manufacturer's account, if it has one, owns what an administrator adds for it.
      const ownerId = admin
        ? ((
            await this.db.one<{ id: string }>(
              `SELECT id FROM users WHERE supplier_id = $1 AND role = 'supplier' ORDER BY id LIMIT 1`,
              [supplierId],
            )
          )?.id ?? null)
        : user.id;
      // A negative, falling position lists new products first.
      await this.db.query(
        `INSERT INTO products (name, category, description, price, currency, moq, unit,
           lead_time_days, photo, sample_price, tiers, images, id, supplier_id, owner_id, art, position)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'warehouse',
           -nextval('ids'))`,
        [...values, productId, supplierId, ownerId],
      );
    }
    await this.cache.clear();
    return this.detail(productId);
  }
}

/** `category` and `createdAt` are internal: the contract's Supplier does not have them. */
function withoutCategory({ category, createdAt, ...supplier }: Record<string, unknown>) {
  return supplier;
}
