import {
  Body as Payload,
  Controller,
  Get,
  HttpCode,
  OnApplicationBootstrap,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RouteConfig } from '@nestjs/platform-fastify';
import { MAX_APPLICATION_DOCUMENTS, MAX_DOCUMENT_BYTES, checkDocument } from '../catalog/documents.js';
import { newSupplierDoc, readSupplier } from '../catalog/supplier-input.js';
import { Cache } from '../common/cache.js';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { Body, text } from '../common/input.js';
import { config } from '../config.js';
import { Db } from '../db/db.js';
import { AuthGuard, CurrentUser, USER_COLUMNS, User, publicUser } from './auth.guard.js';
import { hashPassword } from './passwords.js';

const FEE = { amount: 99, currency: 'USD' };
const limited = { rateLimit: { max: config.authRateLimit, timeWindow: '1 minute' } };

const adminOnly = (user: User) => {
  if (user.role !== 'admin') throw forbidden('Only administrators can approve manufacturers.');
};

/** Manufacturer self-registration: details, documents and fee arrive together, then wait. */
@Controller('api')
export class ApplicationsController implements OnApplicationBootstrap {
  constructor(
    private readonly db: Db,
    private readonly jwt: JwtService,
    private readonly cache: Cache,
  ) {}

  /** A demo sign-in for trying the registration, also in databases seeded before it existed. */
  async onApplicationBootstrap() {
    if (!config.demo) return;
    // Only after the seed, which inserts the same user into an empty database.
    await this.db.query(
      `INSERT INTO users (id, email, password_hash, name, company, role)
       SELECT 'u-manufacturer', 'manufacturer@example.com', $1, 'Demo Manufacturer',
         'Not registered yet', 'supplier'
       WHERE EXISTS (SELECT 1 FROM suppliers) ON CONFLICT DO NOTHING`,
      [await hashPassword('password123')],
    );
  }

  @Get('manufacturers/fee')
  fee() {
    return FEE;
  }

  @Post('manufacturers/applications')
  @RouteConfig(limited)
  submit(@Payload() body: Body) {
    return this.apply(body);
  }

  /** For a manufacturer who already has a sign-in but no company yet. */
  @Post('manufacturers/onboarding')
  @UseGuards(AuthGuard)
  onboard(@CurrentUser() user: User, @Payload() body: Body) {
    if (user.role !== 'supplier' || user.supplierId)
      throw forbidden('This account cannot register a company.');
    return this.apply(body, user);
  }

  private async apply(body: Body, account?: User) {
    // A real payment provider must confirm the money before an application is taken.
    if (!config.demo) throw invalid('Payments are not connected yet.');
    const { input, fields } = readSupplier(body?.['company'] as Body);
    const contactName = text(body, 'contactName', 100);
    const email = text(body, 'email', 200);
    const password = typeof body?.['password'] === 'string' ? body['password'] : '';
    const method = text(body, 'paymentMethod', 20);
    if (!account) {
      if (contactName.length < 2) fields['contactName'] = 'Enter your name.';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields['email'] = 'Enter a valid email.';
      else if (await this.db.one('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]))
        fields['email'] = 'This email is already registered.';
      if (password.length < 8 || password.length > 200)
        fields['password'] = 'Use at least 8 characters.';
    }
    if (
      !fields['name'] &&
      (await this.db.one(`SELECT 1 FROM suppliers WHERE lower(doc->>'name') = lower($1)`, [
        input.name,
      ]))
    )
      fields['name'] = 'A manufacturer with this name already exists.';
    if (!['card', 'bank', 'upi'].includes(method))
      fields['paymentMethod'] = 'Choose a payment method.';

    const given = Array.isArray(body?.['documents']) ? (body['documents'] as Body[]) : [];
    const documents: { name: string; size: number; content: string }[] = [];
    if (!given.length || given.length > MAX_APPLICATION_DOCUMENTS)
      fields['documents'] = `Add 1 to ${MAX_APPLICATION_DOCUMENTS} documents.`;
    else
      for (const document of given) {
        const name = text(document, 'name', 120);
        const file = checkDocument(document?.['content']);
        if (!name) fields['documents'] = 'Every document needs a name.';
        else if ('problem' in file) fields['documents'] = `${name}: ${file.problem}`;
        else documents.push({ name, size: file.size, content: document!['content'] as string });
      }
    if (documents.reduce((sum, d) => sum + d.size, 0) > MAX_DOCUMENT_BYTES)
      fields['documents'] = 'The documents are larger than 5 MB together.';
    if (Object.keys(fields).length) throw invalid('Check the highlighted fields.', fields);

    const hash = account ? '' : await hashPassword(password);
    const supplierId = await this.db.id('s');
    const userId = account?.id ?? (await this.db.id('u'));
    const documentIds = await Promise.all(documents.map(() => this.db.id('d')));
    const registration = {
      fee: FEE.amount,
      currency: FEE.currency,
      method,
      reference: `DEMO-${supplierId.toUpperCase()}`,
      paidAt: new Date().toISOString(),
    };
    // Everything is saved together, or nothing is.
    await this.db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO suppliers
           (id, category, country, verified, rating, ships_to, doc, status, registration)
         VALUES ($1, $2, $3, false, 0, $4, $5, 'pending', $6)`,
        [
          supplierId,
          input.category,
          input.country,
          input.shipsTo,
          JSON.stringify(newSupplierDoc(supplierId, input)),
          JSON.stringify(registration),
        ],
      );
      if (account) {
        // Checked again here, so two quick submits cannot register two companies.
        const [linked] = await tx.query(
          `UPDATE users SET supplier_id = $2, company = $3
           WHERE id = $1 AND supplier_id IS NULL RETURNING id`,
          [userId, supplierId, input.name],
        );
        if (!linked) throw invalid('This account already registered a company.');
      } else
        await tx.query(
          `INSERT INTO users (id, email, password_hash, name, company, role, supplier_id)
           VALUES ($1, $2, $3, $4, $5, 'supplier', $6)`,
          [userId, email, hash, contactName, input.name, supplierId],
        );
      for (const [index, d] of documents.entries())
        await tx.query(
          `INSERT INTO supplier_documents (id, supplier_id, name, size, content)
           VALUES ($1, $2, $3, $4, $5)`,
          [documentIds[index], supplierId, d.name, d.size, d.content],
        );
    });
    const user = await this.db.one<User>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [
      userId,
    ]);
    return { token: await this.jwt.signAsync({ sub: userId }), user: publicUser(user!) };
  }

  @Get('manufacturers/application')
  @UseGuards(AuthGuard)
  async own(@CurrentUser() user: User) {
    if (user.role !== 'supplier' || !user.supplierId)
      throw forbidden('Only registered manufacturers have an application.');
    return this.db.one('SELECT status FROM suppliers WHERE id = $1', [user.supplierId]);
  }

  @Get('admin/applications')
  @UseGuards(AuthGuard)
  list(@CurrentUser() admin: User) {
    adminOnly(admin);
    return this.db.query(
      `SELECT s.id, s.doc->>'name' AS name, s.country, s.doc->>'city' AS city,
         u.name AS "contactName", u.email, (s.registration->>'fee')::float8 AS fee,
         s.registration->>'currency' AS currency, s.registration->>'method' AS method,
         s.registration->>'reference' AS reference
       FROM suppliers s JOIN users u ON u.supplier_id = s.id
       WHERE s.status = 'pending' AND s.registration IS NOT NULL
       ORDER BY s.registration->>'paidAt'`,
    );
  }

  @Post('admin/applications/:id/approve')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async approve(@CurrentUser() admin: User, @Param('id') id: string) {
    adminOnly(admin);
    // Approving means the documents were checked. Listed from today, so it shows at the top.
    const row = await this.db.one(
      `UPDATE suppliers SET status = 'approved', verified = true,
         doc = jsonb_set(doc, '{createdAt}', to_jsonb($2::text))
       WHERE id = $1 AND status = 'pending' RETURNING id`,
      [id, new Date().toISOString()],
    );
    if (!row) throw notFound('There is no pending application for this manufacturer.');
    await this.cache.clear();
  }
}
