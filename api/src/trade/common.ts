import { Queryable } from '../db/db.js';

export interface SupplierRef {
  id: string;
  name: string;
  /** Without a sign-in, a sample supplier answers by itself in demo mode. */
  hasAccount: boolean;
}

export const SUPPLIER_REF = `s.id, s.doc->>'name' AS name,
  EXISTS (SELECT 1 FROM users u WHERE u.supplier_id = s.id) AS "hasAccount"`;

export async function supplierRef(db: Queryable, id: string): Promise<SupplierRef | undefined> {
  const [row] = await db.query<SupplierRef>(
    `SELECT ${SUPPLIER_REF} FROM suppliers s WHERE s.id = $1`,
    [id],
  );
  return row;
}

export const title = (product: { name: string; headline?: string }) =>
  product.headline ? `${product.headline} (${product.name})` : product.name;
