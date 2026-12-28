import { Injectable } from '@nestjs/common';
import { User } from '../auth/auth.guard.js';
import { CatalogService, Product } from '../catalog/catalog.service.js';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { Body, number, round, text } from '../common/input.js';
import { config } from '../config.js';
import { Db, Queryable } from '../db/db.js';
import { SupplierRef, supplierRef, title } from './common.js';

export interface OrderLine {
  productId: string | null;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  image: string;
  sample: boolean;
}

export const unitPriceFor = (product: Product, quantity: number) =>
  product.tiers.reduce(
    (price, tier) => (quantity >= tier.minQty ? tier.unitPrice : price),
    product.price,
  );

export function lineProblem(
  product: Product | undefined,
  quantity: number,
  destination: string,
  sample = false,
): string | null {
  if (!product) return 'A product in the request no longer exists.';
  if (sample ? quantity !== 1 : !Number.isInteger(quantity) || quantity < product.moq || quantity > 1e7)
    return `${product.name}: the minimum order is ${product.moq} ${product.unit}.`;
  if (!product.shipsTo.includes(destination))
    return `${product.name} cannot be shipped to ${destination || 'that destination'}.`;
  return null;
}

export const lineFor = (
  product: Product,
  quantity: number,
  unitPrice: number,
  sample = false,
): OrderLine => ({
  productId: product.id,
  name: title(product),
  quantity,
  unit: product.unit,
  unitPrice,
  image: product.photo ?? product.art ?? 'warehouse',
  sample,
});

const event = (order: any, status: string, note: string) => {
  order.status = status;
  order.events.push({ status, at: new Date().toISOString(), note });
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly db: Db,
    private readonly catalog: CatalogService,
  ) {}

  /** One order, waiting for payment. */
  async create(
    tx: Queryable,
    input: {
      buyer: User;
      supplier: SupplierRef;
      destination: string;
      lines: OrderLine[];
      method?: string;
      payment?: string;
      address?: object;
    },
  ) {
    const [settings] = await tx.query(`SELECT value FROM settings WHERE key = 'shipping'`);
    const rates = settings.value as { id: string; fee: number; percent: number }[];
    const rate = rates.find((r) => r.id === input.method) ?? rates[0]!;
    const goodsTotal = round(input.lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));
    const shippingFee = round(rate.fee + (goodsTotal * rate.percent) / 100);
    const createdAt = new Date().toISOString();
    const order: any = {
      id: await this.db.id('o', tx),
      buyerName: input.buyer.company || input.buyer.name,
      supplierId: input.supplier.id,
      supplierName: input.supplier.name,
      createdAt,
      destination: input.destination,
      currency: 'USD',
      goodsTotal,
      shippingFee,
      total: round(goodsTotal + shippingFee),
      shippingMethod: rate.id,
      paymentMethod: ['bank', 'card', 'credit'].includes(input.payment ?? '')
        ? input.payment
        : 'bank',
      ...(input.address ? { address: input.address } : {}),
      reviewed: false,
      paidOut: false,
      lines: input.lines,
      events: [],
    };
    event(order, 'pending_payment', 'Order placed. Waiting for payment.');
    await tx.query(
      `INSERT INTO orders (id, buyer_id, supplier_id, status, created_at, doc)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [order.id, input.buyer.id, input.supplier.id, order.status, createdAt, JSON.stringify(order)],
    );
    return order;
  }

  async list(user: User) {
    const [where, params] =
      user.role === 'admin'
        ? ['', []]
        : user.role === 'buyer'
          ? ['WHERE buyer_id = $1', [user.id]]
          : ['WHERE supplier_id = $1', [user.supplierId]];
    const rows = await this.db.query(
      `SELECT doc FROM orders ${where} ORDER BY created_at DESC, length(id) DESC, id DESC LIMIT 200`,
      params,
    );
    return rows.map((row) => row.doc);
  }

  /** One order per supplier. Price, MOQ and destination are never trusted from the client. */
  async checkout(user: User, body: Body) {
    if (user.role !== 'buyer') throw forbidden('Only buyer accounts can do this.');
    const input = Array.isArray(body?.['lines']) ? (body['lines'] as Body[]) : [];
    if (!input.length) throw invalid('The cart is empty.');
    if (input.length > 100) throw invalid('An order can have at most 100 lines.');
    const given = body?.['address'] as Body;
    const address = {
      company: text(given, 'company', 100),
      contact: text(given, 'contact', 100),
      line1: text(given, 'line1', 200),
      city: text(given, 'city', 100),
      postalCode: text(given, 'postalCode', 20),
    };
    if (Object.values(address).some((v) => !v)) throw invalid('Complete the delivery address.');
    const destination = text(body, 'destination', 60);

    const lines = await Promise.all(
      input.map(async (line) => {
        const product = await this.catalog.find(text(line, 'productId', 40));
        const quantity = number(line, 'quantity');
        const sample = line?.['sample'] === true;
        const problem = lineProblem(product, quantity, destination, sample);
        if (problem) throw invalid(problem);
        return { product: product!, quantity, sample };
      }),
    );
    const bySupplier = Map.groupBy(lines, (l) => l.product.supplierId);

    // All orders of one checkout are saved together, or none.
    return this.db.transaction(async (tx) => {
      const created = [];
      for (const [supplierId, group] of bySupplier) {
        created.push(
          await this.create(tx, {
            buyer: user,
            supplier: (await supplierRef(tx, supplierId))!,
            destination,
            method: text(body, 'shippingMethod', 20),
            payment: text(body, 'paymentMethod', 20),
            address,
            lines: group.map((l) =>
              lineFor(
                l.product,
                l.quantity,
                l.sample ? l.product.samplePrice : unitPriceFor(l.product, l.quantity),
                l.sample,
              ),
            ),
          }),
        );
      }
      return created;
    });
  }

  act(user: User, id: string, body: Body) {
    return this.db.transaction(async (tx) => {
      // The row stays locked until commit, so a double click cannot pay twice.
      const [row] = await tx.query(
        'SELECT buyer_id, supplier_id, doc FROM orders WHERE id = $1 FOR UPDATE',
        [id],
      );
      const mine =
        row &&
        (user.role === 'admin' ||
          (user.role === 'buyer' ? row.buyer_id === user.id : row.supplier_id === user.supplierId));
      if (!mine) throw notFound('Order not found.');
      const order = row.doc;
      await this.apply(tx, user, order, body);
      await tx.query('UPDATE orders SET status = $2, doc = $3 WHERE id = $1', [
        id,
        order.status,
        JSON.stringify(order),
      ]);
      return order;
    });
  }

  private async apply(tx: Queryable, user: User, order: any, body: Body): Promise<void> {
    const is = (role: User['role'], status: string) => user.role === role && order.status === status;
    const action = text(body, 'action', 20);
    if (action === 'pay' && is('buyer', 'pending_payment')) {
      // A real payment provider must confirm the money before this status changes.
      if (!config.demo) throw invalid('Payments are not connected yet.');
      event(order, 'paid', 'Simulated payment received and held by the platform.');
      const supplier = (await supplierRef(tx, order.supplierId))!;
      if (!supplier.hasAccount) {
        event(order, 'confirmed', 'Sample supplier confirmed the order.');
        order.tracking = `DEMO-${order.id.toUpperCase()}`;
        event(order, 'shipped', `Shipped. Tracking ${order.tracking}.`);
      }
    } else if (action === 'cancel' && is('buyer', 'pending_payment')) {
      event(order, 'cancelled', 'Cancelled by the buyer before payment.');
    } else if (action === 'confirm' && is('supplier', 'paid')) {
      event(order, 'confirmed', 'Supplier confirmed the order and started preparing it.');
    } else if (action === 'ship' && is('supplier', 'confirmed')) {
      const tracking = text(body, 'tracking', 60);
      if (!tracking) throw invalid('Enter a tracking number.');
      order.tracking = tracking;
      event(order, 'shipped', `Shipped. Tracking ${tracking}.`);
    } else if (action === 'receive' && is('buyer', 'shipped')) {
      event(order, 'completed', 'Buyer confirmed receipt. Supplier payout is due.');
    } else if (action === 'review' && is('buyer', 'completed') && !order.reviewed) {
      const comment = text(body, 'comment', 300);
      const rating = Math.round(number(body, 'rating'));
      if (!(rating >= 1 && rating <= 5) || !comment)
        throw invalid('Choose a rating and write a comment.');
      order.reviewed = true;
      for (const line of order.lines as OrderLine[])
        if (line.productId)
          await tx.query(
            'INSERT INTO reviews (product_id, author, rating, comment) VALUES ($1, $2, $3, $4)',
            [line.productId, `${order.buyerName}, ${order.destination}`, rating, comment],
          );
    } else if (action === 'payout' && is('admin', 'completed') && !order.paidOut) {
      order.paidOut = true;
      event(order, 'completed', 'Payout released to the supplier.');
    } else {
      throw invalid('That step is not possible for this order.');
    }
  }
}
