import { Injectable } from '@nestjs/common';
import { User } from '../auth/auth.guard.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { invalid, notFound } from '../common/errors.js';
import { Body, text } from '../common/input.js';
import { config } from '../config.js';
import { Db } from '../db/db.js';
import { supplierRef, title } from './common.js';

const REPLY =
  'Automatic reply from this sample supplier: thank you, we will come back with details. You can also request a quote from the product page.';

@Injectable()
export class MessagesService {
  constructor(
    private readonly db: Db,
    private readonly catalog: CatalogService,
  ) {}

  private async load(user: User, id?: string) {
    // Administrators share the support threads and never see what buyers write.
    const params: string[] = [];
    const own =
      user.role === 'admin'
        ? 'c.support'
        : user.role === 'buyer'
          ? `c.buyer_id = $${params.push(user.id)}`
          : `c.supplier_id = $${params.push(user.supplierId ?? '')}`;
    const one = id ? `AND c.id = $${params.push(id)}` : '';
    const rows = await this.db.query(
      `SELECT c.id, c.supplier_id AS "supplierId", s.doc->>'name' AS "supplierName",
         CASE WHEN c.support THEN 'Platform admin'
           ELSE coalesce(nullif(u.company, ''), u.name) END AS "buyerName",
         c.product_id AS "productId", c.product_name AS "productName",
         (SELECT coalesce(jsonb_agg(jsonb_build_object('from', m.sender, 'text', m.body,
            'at', m.at) ORDER BY m.id), '[]') FROM messages m WHERE m.conversation_id = c.id)
           AS messages
       FROM conversations c JOIN suppliers s ON s.id = c.supplier_id
         JOIN users u ON u.id = c.buyer_id
       WHERE ${own} ${one}
       ORDER BY c.updated_at DESC LIMIT 100`,
      params,
    );
    for (const row of rows)
      for (const key of ['productId', 'productName']) if (row[key] === null) delete row[key];
    return rows;
  }

  list(user: User) {
    return this.load(user);
  }

  async send(user: User, body: Body) {
    const message = text(body, 'text', 500);
    if (!message) throw invalid('Write a message.');
    const from = user.role;
    let id = text(body, 'conversationId', 40);

    if (id) {
      if (!(await this.load(user, id)).length) throw notFound('Conversation not found.');
    } else {
      const supplier = await supplierRef(this.db, text(body, 'supplierId', 40));
      // Suppliers only reply; buyers and administrators start a conversation.
      if (!supplier || user.role === 'supplier') throw notFound('Conversation not found.');
      const support = user.role === 'admin';
      const row = await this.db.one<{ id: string }>(
        `INSERT INTO conversations (id, buyer_id, supplier_id, support, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT ${support ? '(supplier_id) WHERE support' : '(buyer_id, supplier_id)'}
         DO UPDATE SET updated_at = now() RETURNING id`,
        [await this.db.id('c'), user.id, supplier.id, support],
      );
      id = row!.id;
    }

    const product = await this.catalog.find(text(body, 'productId', 40));
    const conversation = await this.db.one<{ supplier_id: string }>(
      `UPDATE conversations SET updated_at = now(),
         product_id = coalesce($2, product_id), product_name = coalesce($3, product_name)
       WHERE id = $1 RETURNING supplier_id`,
      [id, product?.id ?? null, product ? title(product) : null],
    );
    const add = (sender: string, content: string) =>
      this.db.query(
        'INSERT INTO messages (conversation_id, sender, body, at) VALUES ($1, $2, $3, now())',
        [id, sender, content],
      );
    await add(from, message);
    const supplier = await supplierRef(this.db, conversation!.supplier_id);
    if (config.demo && from === 'buyer' && !supplier!.hasAccount) await add('supplier', REPLY);
    return (await this.load(user, id))[0];
  }
}
