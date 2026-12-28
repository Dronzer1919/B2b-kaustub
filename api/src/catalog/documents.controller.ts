import {
  Body as Payload,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, CurrentUser, User } from '../auth/auth.guard.js';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { Body, text } from '../common/input.js';
import { Db } from '../db/db.js';
import { MAX_DOCUMENTS, checkDocument } from './documents.js';

const META = `id, name, size, uploaded_at AS "uploadedAt"`;

@Controller('api/suppliers/:supplierId/documents')
@UseGuards(AuthGuard)
export class DocumentsController {
  constructor(private readonly db: Db) {}

  private allow(user: User, supplierId: string) {
    const own = user.role === 'supplier' && user.supplierId === supplierId;
    if (user.role !== 'admin' && !own)
      throw forbidden('These documents belong to another manufacturer.');
  }

  @Get()
  list(@CurrentUser() user: User, @Param('supplierId') supplierId: string) {
    this.allow(user, supplierId);
    return this.db.query(
      `SELECT ${META} FROM supplier_documents WHERE supplier_id = $1
       ORDER BY uploaded_at DESC, id DESC`,
      [supplierId],
    );
  }

  @Post()
  async upload(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
    @Payload() body: Body,
  ) {
    this.allow(user, supplierId);
    const name = text(body, 'name', 120);
    const file = checkDocument(body?.['content']);
    if (!name) throw invalid('The file needs a name.');
    if ('problem' in file) throw invalid(file.problem);
    if (!(await this.db.one('SELECT 1 FROM suppliers WHERE id = $1', [supplierId])))
      throw notFound('Supplier not found.');
    const held = await this.db.one<{ n: number }>(
      'SELECT count(*)::int AS n FROM supplier_documents WHERE supplier_id = $1',
      [supplierId],
    );
    if (held!.n >= MAX_DOCUMENTS)
      throw invalid(`At most ${MAX_DOCUMENTS} documents. Delete one first.`);
    return this.db.one(
      `INSERT INTO supplier_documents (id, supplier_id, name, size, content)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${META}`,
      [await this.db.id('d'), supplierId, name, file.size, body!['content']],
    );
  }

  @Get(':id')
  async content(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
    @Param('id') id: string,
  ) {
    this.allow(user, supplierId);
    const row = await this.db.one(
      'SELECT name, content FROM supplier_documents WHERE id = $1 AND supplier_id = $2',
      [id, supplierId],
    );
    if (!row) throw notFound('Document not found.');
    return row;
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
    @Param('id') id: string,
  ) {
    this.allow(user, supplierId);
    const row = await this.db.one(
      'DELETE FROM supplier_documents WHERE id = $1 AND supplier_id = $2 RETURNING id',
      [id, supplierId],
    );
    if (!row) throw notFound('Document not found.');
  }
}
