import {
  Body as Payload,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { Body, text } from '../common/input.js';
import { Db } from '../db/db.js';
import { AuthGuard, CurrentUser, User } from './auth.guard.js';
import { hashPassword } from './passwords.js';

/** Never the password hash. */
const ROW = `u.id, u.name, u.email, u.company, u.role, u.supplier_id AS "supplierId", u.status,
  (SELECT count(*)::int FROM orders o WHERE o.buyer_id = u.id) AS orders,
  (SELECT coalesce(sum((o.doc->>'total')::numeric), 0)::float8 FROM orders o
     WHERE o.buyer_id = u.id AND o.status NOT IN ('pending_payment', 'cancelled')) AS paid`;

const clean = ({ supplierId, ...user }: any) => (supplierId ? { ...user, supplierId } : user);

const adminOnly = (user: User) => {
  if (user.role !== 'admin') throw forbidden('Only administrators can manage users.');
};

/** User management for administrators. */
@Controller('api/admin/users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(private readonly db: Db) {}

  @Get()
  async list(@CurrentUser() admin: User, @Query() query: Record<string, string>) {
    adminOnly(admin);
    const value = (key: string) => (typeof query[key] === 'string' ? query[key]!.trim() : '');
    const params: unknown[] = [];
    let filter = '';
    if (value('q')) {
      params.push(`%${value('q').replace(/[\\%_]/g, '\\$&')}%`);
      filter = `WHERE concat_ws(' ', u.name, u.email, u.company) ILIKE $1`;
    }
    const start = Math.max(0, Math.floor(Number(value('cursor'))) || 0);
    const limit = Math.min(Math.max(1, Math.floor(Number(value('limit'))) || 20), 200);
    const [count, rows] = await Promise.all([
      this.db.one<{ total: number }>(`SELECT count(*)::int AS total FROM users u ${filter}`, params),
      // Ids end in a rising number, so the newest user comes first.
      this.db.query(
        `SELECT ${ROW} FROM users u ${filter} ORDER BY length(u.id) DESC, u.id DESC
         LIMIT ${limit} OFFSET ${start}`,
        params,
      ),
    ]);
    const total = count!.total;
    return {
      items: rows.map(clean),
      nextCursor: start + limit < total ? String(start + limit) : null,
      total,
    };
  }

  @Post()
  async create(@CurrentUser() admin: User, @Payload() body: Body) {
    adminOnly(admin);
    const name = text(body, 'name', 100);
    const company = text(body, 'company', 100);
    const email = text(body, 'email', 200);
    const role = text(body, 'role', 20);
    const supplierId = role === 'supplier' ? text(body, 'supplierId', 40) : '';
    const password = typeof body?.['password'] === 'string' ? body['password'] : '';
    const fields: Record<string, string> = {};
    if (name.length < 2) fields['name'] = 'Enter a name.';
    if (company.length < 2) fields['company'] = 'Enter a company.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields['email'] = 'Enter a valid email.';
    else if (await this.db.one('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]))
      fields['email'] = 'This email is already registered.';
    if (password.length < 8 || password.length > 200)
      fields['password'] = 'Use at least 8 characters.';
    if (!['buyer', 'supplier', 'admin'].includes(role)) fields['role'] = 'Choose a role.';
    if (
      role === 'supplier' &&
      !(await this.db.one('SELECT 1 FROM suppliers WHERE id = $1', [supplierId]))
    )
      fields['supplierId'] = 'Choose a manufacturer.';
    if (Object.keys(fields).length) throw invalid('Check the highlighted fields.', fields);

    const id = await this.db.id('u');
    await this.db.query(
      `INSERT INTO users (id, email, password_hash, name, company, role, supplier_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, email, await hashPassword(password), name, company, role, supplierId || null],
    );
    return this.find(id);
  }

  @Post(':id/status')
  @HttpCode(200)
  async setStatus(@CurrentUser() admin: User, @Param('id') id: string, @Payload() body: Body) {
    adminOnly(admin);
    const status = text(body, 'status', 20);
    if (!['active', 'suspended'].includes(status)) throw invalid('Choose a status.');
    // This also means at least one administrator always stays active.
    if (id === admin.id) throw invalid('You cannot change your own status.');
    await this.db.query('UPDATE users SET status = $2 WHERE id = $1', [id, status]);
    return this.find(id);
  }

  private async find(id: string) {
    const row = await this.db.one(`SELECT ${ROW} FROM users u WHERE u.id = $1`, [id]);
    if (!row) throw notFound('User not found.');
    return clean(row);
  }
}
