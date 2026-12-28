import { Injectable } from '@nestjs/common';
import { User } from '../auth/auth.guard.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { Body, number, round, text } from '../common/input.js';
import { config } from '../config.js';
import { Db } from '../db/db.js';
import { SUPPLIER_REF, SupplierRef, supplierRef, title } from './common.js';
import { OrdersService, lineFor, lineProblem, unitPriceFor } from './orders.service.js';

const SAMPLE_TERMS = 'Sample quote. Ex-works; freight, duties and taxes excluded.';

const view = (row: any, quotes = row.quotes) => ({
  ...row.doc,
  id: row.id,
  status: row.status,
  quotes,
});

@Injectable()
export class RfqsService {
  constructor(
    private readonly db: Db,
    private readonly catalog: CatalogService,
    private readonly orders: OrdersService,
  ) {}

  private async quote(
    supplier: SupplierRef,
    unitPrice: number,
    leadTimeDays: number,
    terms: string,
  ) {
    return {
      id: await this.db.id('q'),
      supplierId: supplier.id,
      supplierName: supplier.name,
      unitPrice: round(unitPrice),
      currency: 'USD',
      leadTimeDays,
      terms,
      validUntil: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    };
  }

  async list(user: User) {
    const [where, params] =
      user.role === 'admin'
        ? ['', []]
        : user.role === 'buyer'
          ? ['WHERE buyer_id = $1', [user.id]]
          : ['WHERE supplier_ids @> ARRAY[$1]::text[]', [user.supplierId]];
    const rows = await this.db.query(
      `SELECT id, status, quotes, doc FROM rfqs ${where} ORDER BY created_at DESC LIMIT 200`,
      params,
    );
    // A supplier never sees the offers of competitors.
    return rows.map((row) =>
      view(
        row,
        user.role === 'supplier'
          ? row.quotes.filter((q: any) => q.supplierId === user.supplierId)
          : row.quotes,
      ),
    );
  }

  async create(buyer: User, body: Body) {
    if (buyer.role !== 'buyer') throw forbidden('Only buyer accounts can do this.');
    const quantity = number(body, 'quantity');
    const destination = text(body, 'destination', 60);
    const createdAt = new Date().toISOString();
    const base = {
      buyerName: buyer.company || buyer.name,
      createdAt,
      quantity,
      destination,
      targetDate: text(body, 'targetDate', 10) || null,
      message: text(body, 'message', 500),
    };
    const quotes: object[] = [];
    let doc: any;
    let supplierIds: string[];

    const productId = text(body, 'productId', 40);
    if (productId) {
      const product = await this.catalog.find(productId);
      const problem = lineProblem(product, quantity, destination);
      if (problem) throw invalid(problem);
      doc = { ...base, productId, productName: title(product!), unit: product!.unit };
      supplierIds = [product!.supplierId];
      const supplier = (await supplierRef(this.db, product!.supplierId))!;
      if (config.demo && !supplier.hasAccount)
        quotes.push(
          await this.quote(
            supplier,
            unitPriceFor(product!, quantity) * 0.98,
            product!.leadTimeDays,
            SAMPLE_TERMS,
          ),
        );
    } else {
      const name = text(body, 'title', 100);
      const category = text(body, 'category', 20);
      if (name.length < 3) throw invalid('Say what you want to source.');
      if (!['electronics', 'grocery'].includes(category)) throw invalid('Choose a category.');
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1e7)
        throw invalid('Enter a quantity of 1 or more.');
      const matching = await this.db.query<SupplierRef>(
        `SELECT ${SUPPLIER_REF} FROM suppliers s
         WHERE s.status = 'approved' AND s.category = $1 AND $2 = ANY (s.ships_to) ORDER BY length(s.id), s.id`,
        [category, destination],
      );
      if (!matching.length) throw invalid(`No supplier ships to ${destination} yet.`);
      const target = number(body, 'targetPrice');
      doc = {
        ...base,
        productId: null,
        productName: name,
        unit: text(body, 'unit', 20) || 'piece',
        ...(target > 0 ? { targetPrice: target } : {}),
      };
      supplierIds = matching.map((s) => s.id);
      if (config.demo) {
        const sample = matching.filter((s) => !s.hasAccount).slice(0, 3);
        for (const [index, supplier] of sample.entries())
          quotes.push(
            await this.quote(
              supplier,
              (target > 0 ? target : 50) * (1.08 - index * 0.06),
              7 + index * 5,
              SAMPLE_TERMS,
            ),
          );
      }
    }
    const row = {
      id: await this.db.id('r'),
      status: quotes.length ? 'quoted' : 'open',
      quotes,
      doc,
    };
    await this.db.query(
      `INSERT INTO rfqs (id, buyer_id, product_id, supplier_ids, status, created_at, quotes, doc)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [row.id, buyer.id, doc.productId, supplierIds, row.status, createdAt,
        JSON.stringify(quotes), JSON.stringify(doc)],
    );
    return view(row);
  }

  async sendQuote(user: User, id: string, body: Body) {
    const price = number(body, 'unitPrice');
    const lead = number(body, 'leadTimeDays');
    const terms = text(body, 'terms', 300);
    const supplier = user.supplierId ? await supplierRef(this.db, user.supplierId) : undefined;
    const quote =
      supplier && price >= 0.01 && price < 1e9 && Number.isInteger(lead) && lead >= 0 && terms
        ? await this.quote(supplier, price, lead, terms)
        : null;
    return this.db.transaction(async (tx) => {
      const [row] = await tx.query('SELECT * FROM rfqs WHERE id = $1 FOR UPDATE', [id]);
      if (!row) throw notFound('Request not found.');
      if (row.status === 'accepted') throw invalid('This request is already ordered.');
      if (!row.supplier_ids.includes(user.supplierId))
        throw forbidden('This request was not sent to you.');
      if (!quote) throw invalid('Enter a price, lead time and terms.');
      const quotes = [...row.quotes.filter((q: any) => q.supplierId !== user.supplierId), quote];
      await tx.query(`UPDATE rfqs SET status = 'quoted', quotes = $2 WHERE id = $1`, [
        id,
        JSON.stringify(quotes),
      ]);
      return view({ ...row, status: 'quoted' }, [quote]);
    });
  }

  accept(user: User, id: string, body: Body) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.query('SELECT * FROM rfqs WHERE id = $1 FOR UPDATE', [id]);
      if (!row) throw notFound('Request not found.');
      if (row.status === 'accepted') throw invalid('This request is already ordered.');
      if (row.buyer_id !== user.id) throw forbidden('This is not your request.');
      const quote = row.quotes.find((q: any) => q.id === text(body, 'quoteId', 40));
      if (!quote) throw invalid('There is no quote to accept.');
      const product = row.product_id ? await this.catalog.find(row.product_id, tx) : undefined;
      await tx.query(`UPDATE rfqs SET status = 'accepted' WHERE id = $1`, [id]);
      return this.orders.create(tx, {
        buyer: user,
        supplier: (await supplierRef(tx, quote.supplierId))!,
        destination: row.doc.destination,
        method: 'sea',
        lines: [
          product
            ? lineFor(product, row.doc.quantity, quote.unitPrice)
            : {
                productId: null,
                name: row.doc.productName,
                quantity: row.doc.quantity,
                unit: row.doc.unit,
                unitPrice: quote.unitPrice,
                image: 'containers',
                sample: false,
              },
        ],
      });
    });
  }
}
