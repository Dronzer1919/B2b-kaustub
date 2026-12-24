// The one mock of contract/openapi.yaml, used by the local server and by unit tests.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const seed = JSON.parse(readFileSync(resolve(process.cwd(), 'contract/examples/seed.json'), 'utf8'));

export function createMockApi() {
  let products = Array.from({ length: seed.count }, (_, index) => {
    const n = index + 1;
    const template = seed.templates[index % seed.templates.length];
    const supplier = seed.suppliers[index % seed.suppliers.length];
    return {
      id: `p-${n}`,
      name: `Product ${n}`,
      category: template.category,
      price: n + 10,
      currency: seed.currency,
      moq: (index % 5) * 10 + 10,
      unit: template.unit,
      supplierName: supplier.name,
      supplierCountry: supplier.country,
      description: template.description,
      leadTimeDays: (index % 14) + 1,
      ownerId: n <= 3 ? 'u-supplier' : null,
      photo: null,
    };
  });
  let created = 0;

  const error = (status, code, message, fields) => ({
    status,
    body: fields ? { code, message, fields } : { code, message },
  });

  const summary = ({ description, leadTimeDays, ownerId, photo, ...rest }) => rest;

  const userFor = (authorization) =>
    seed.users.find((user) => authorization === `Bearer token-${user.id}`);

  function validate(input) {
    const fields = {};
    const text = (key, min, max) => {
      const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
      if (value.length < min || value.length > max) fields[key] = `Use ${min} to ${max} characters.`;
    };
    text('name', 3, 80);
    text('description', 1, 500);
    text('unit', 1, 20);
    if (!['electronics', 'grocery'].includes(input?.category)) fields.category = 'Choose a category.';
    if (!(input?.price >= 0.01)) fields.price = 'Price must be at least 0.01.';
    if (!/^[A-Z]{3}$/.test(input?.currency ?? '')) fields.currency = 'Use a 3-letter code.';
    if (!Number.isInteger(input?.moq) || input.moq < 1) fields.moq = 'MOQ must be 1 or more.';
    if (!Number.isInteger(input?.leadTimeDays) || input.leadTimeDays < 0)
      fields.leadTimeDays = 'Lead time must be 0 or more.';
    // A business rule only the server knows, so field errors can be shown from a real response.
    if (!fields.name && products.some((p) => p.name === input.name.trim() && p.id !== input.id))
      fields.name = 'A product with this name already exists.';
    return Object.keys(fields).length ? fields : null;
  }

  function list(params) {
    const q = (params.get('q') ?? '').trim().toLowerCase();
    const category = params.get('category');
    const country = params.get('country');
    const maxMoq = Number(params.get('maxMoq')) || Infinity;
    const start = Number(params.get('cursor')) || 0;
    const limit = Math.min(Number(params.get('limit')) || 100, 10000);
    const matches = products.filter(
      (p) =>
        (!q || p.name.toLowerCase().includes(q)) &&
        (!category || p.category === category) &&
        (!country || p.supplierCountry === country) &&
        p.moq <= maxMoq,
    );
    const end = start + limit;
    return {
      status: 200,
      body: {
        items: matches.slice(start, end).map(summary),
        nextCursor: end < matches.length ? String(end) : null,
        total: matches.length,
      },
    };
  }

  return function handle({ method, url, authorization, body }) {
    const { pathname, searchParams } = new URL(url, 'http://mock');

    if (method === 'POST' && pathname === '/api/session') {
      const user = seed.users.find((u) => u.email === body?.email && u.password === body?.password);
      if (!user) return error(401, 'bad_credentials', 'Email or password is incorrect.');
      const { password, ...publicUser } = user;
      return { status: 200, body: { token: `token-${user.id}`, user: publicUser } };
    }

    const id = /^\/api\/products\/([^/]+)$/.exec(pathname)?.[1];
    if (method === 'GET' && pathname === '/api/products') return list(searchParams);
    if (method === 'GET' && id) {
      const product = products.find((p) => p.id === id);
      return product ? { status: 200, body: product } : error(404, 'not_found', 'Product not found.');
    }

    const creating = method === 'POST' && pathname === '/api/products';
    if (creating || (method === 'PUT' && id)) {
      const user = userFor(authorization);
      if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
      if (user.role !== 'supplier')
        return error(403, 'forbidden', 'Only supplier accounts can manage products.');
      const existing = creating ? null : products.find((p) => p.id === id);
      if (!creating && !existing) return error(404, 'not_found', 'Product not found.');
      if (existing && existing.ownerId !== user.id)
        return error(403, 'forbidden', 'You can only edit your own products.');
      const fields = validate({ ...body, id: existing?.id });
      if (fields) return error(422, 'invalid', 'Check the highlighted fields.', fields);

      const { name, category, description, price, currency, moq, unit, leadTimeDays, photo } = body;
      const product = {
        id: existing?.id ?? `p-${seed.count + ++created}`,
        name: name.trim(),
        category,
        description,
        price,
        currency,
        moq,
        unit,
        leadTimeDays,
        photo: photo ?? null,
        ownerId: user.id,
        supplierName: existing?.supplierName ?? user.name,
        supplierCountry: existing?.supplierCountry ?? 'India',
      };
      products = existing
        ? products.map((p) => (p.id === product.id ? product : p))
        : [product, ...products];
      return { status: creating ? 201 : 200, body: product };
    }

    return error(404, 'not_found', 'Unknown endpoint.');
  };
}
