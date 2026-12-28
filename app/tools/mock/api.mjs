// The one mock of contract/openapi.yaml, used by the local server and by unit tests.
import { buildProducts, loadData, offerFrom, round, tiersFor } from './data.mjs';
import { error, ok } from './http.mjs';
import { createTrade } from './trade.mjs';

const summary = ({ description, ownerId, photo, tiers, attributes, images, reviewList, ...rest }) =>
  rest;

const sorters = {
  priceAsc: (a, b) => a.price - b.price,
  priceDesc: (a, b) => b.price - a.price,
  leadTime: (a, b) => a.leadTimeDays - b.leadTimeDays,
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0),
  popular: (a, b) => (b.unitsSold ?? 0) - (a.unitsSold ?? 0),
};

export function createMockApi({ demo = false } = {}) {
  const db = loadData();
  db.catalogue = buildProducts(db, demo);
  db.productReviews = {};
  const { users, suppliers, settings } = db;
  const trade = createTrade(db);
  let created = 0;

  const userFor = (authorization) =>
    users.find((user) => authorization === `Bearer token-${user.id}`);
  const session = ({ password, ...user }) => ({ token: `token-${user.id}`, user });

  const publicSupplier = ({ category, ...supplier }) => ({
    ...supplier,
    productCount: db.catalogue.filter((p) => p.supplierId === supplier.id).length,
  });

  function register(body) {
    const fields = {};
    const value = (key) => String(body?.[key] ?? '').trim();
    if (value('name').length < 2) fields.name = 'Enter your name.';
    if (value('company').length < 2) fields.company = 'Enter your company.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value('email'))) fields.email = 'Enter a valid email.';
    else if (users.some((u) => u.email === value('email')))
      fields.email = 'This email is already registered.';
    if (String(body?.password ?? '').length < 8) fields.password = 'Use at least 8 characters.';
    if (Object.keys(fields).length)
      return error(422, 'invalid', 'Check the highlighted fields.', fields);
    const user = {
      id: `u-${users.length + 1}`,
      name: value('name'),
      company: value('company'),
      email: value('email'),
      password: body.password,
      role: 'buyer',
    };
    users.push(user);
    return ok(session(user), 201);
  }

  function home() {
    const firstOfEachKind = [
      ...new Map(db.catalogue.slice(0, 96).map((p) => [p.headline, p])).values(),
    ];
    return ok({
      banners: db.home.banners,
      categories: db.categories,
      deals: firstOfEachKind
        .filter((p) => p.discountPercent)
        .slice(0, 8)
        .map(summary),
      recommended: [...firstOfEachKind]
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 12)
        .map(summary),
      hotSearches: db.home.hotSearches,
      suppliers: suppliers
        .filter((s) => s.verified)
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 4)
        .map((s) => ({
          supplier: publicSupplier(s),
          products: [
            ...new Map(
              db.catalogue.filter((p) => p.supplierId === s.id).map((p) => [p.art, p]),
            ).values(),
          ]
            .slice(0, 3)
            .map(summary),
        })),
      valueProps: db.home.valueProps,
    });
  }

  function list(params) {
    const q = (params.get('q') ?? '').trim().toLowerCase();
    const category = params.get('category');
    const country = params.get('country');
    const shipsTo = params.get('shipsTo');
    const subcategory = params.get('subcategory');
    const supplierId = params.get('supplierId');
    const verified = params.get('verified') === 'true';
    const maxMoq = Number(params.get('maxMoq')) || Infinity;
    const maxPrice = Number(params.get('maxPrice')) || Infinity;
    const start = Number(params.get('cursor')) || 0;
    const limit = Math.min(Number(params.get('limit')) || 100, 10000);
    const matches = db.catalogue.filter(
      (p) =>
        (!q || p.name.toLowerCase().includes(q) || !!p.headline?.toLowerCase().includes(q)) &&
        (!category || p.category === category) &&
        (!subcategory || p.subcategory === subcategory) &&
        (!country || p.supplierCountry === country) &&
        (!shipsTo || !!p.shipsTo?.includes(shipsTo)) &&
        (!supplierId || p.supplierId === supplierId) &&
        (!verified || p.verified) &&
        p.moq <= maxMoq &&
        p.price <= maxPrice,
    );
    const sorter = sorters[params.get('sort')];
    if (sorter) matches.sort(sorter);
    const end = start + limit;
    return ok({
      items: matches.slice(start, end).map(summary),
      nextCursor: end < matches.length ? String(end) : null,
      total: matches.length,
    });
  }

  const detail = (product) => ({
    ...product,
    images: product.photo ? [product.photo] : product.art ? (db.images[product.art] ?? [product.art]) : [],
    reviewList: [...(db.productReviews[product.id] ?? []), ...db.reviews],
  });

  function validate(input) {
    const fields = {};
    const text = (key, min, max) => {
      const value = typeof input?.[key] === 'string' ? input[key].trim() : '';
      if (value.length < min || value.length > max)
        fields[key] = `Use ${min} to ${max} characters.`;
    };
    text('name', 3, 80);
    text('description', 1, 500);
    text('unit', 1, 20);
    if (!['electronics', 'grocery'].includes(input?.category))
      fields.category = 'Choose a category.';
    if (!(input?.price >= 0.01)) fields.price = 'Price must be at least 0.01.';
    if (!/^[A-Z]{3}$/.test(input?.currency ?? '')) fields.currency = 'Use a 3-letter code.';
    if (!Number.isInteger(input?.moq) || input.moq < 1) fields.moq = 'MOQ must be 1 or more.';
    if (!Number.isInteger(input?.leadTimeDays) || input.leadTimeDays < 0)
      fields.leadTimeDays = 'Lead time must be 0 or more.';
    // A business rule only the server knows, so field errors can be shown from a real response.
    if (!fields.name && db.catalogue.some((p) => p.name === input.name.trim() && p.id !== input.id))
      fields.name = 'A product with this name already exists.';
    return Object.keys(fields).length ? fields : null;
  }

  function saveProduct(user, id, body) {
    if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
    if (user.role !== 'supplier')
      return error(403, 'forbidden', 'Only supplier accounts can manage products.');
    const existing = id ? db.catalogue.find((p) => p.id === id) : null;
    if (id && !existing) return error(404, 'not_found', 'Product not found.');
    if (existing && existing.ownerId !== user.id)
      return error(403, 'forbidden', 'You can only edit your own products.');
    const fields = validate({ ...body, id: existing?.id });
    if (fields) return error(422, 'invalid', 'Check the highlighted fields.', fields);

    const { name, category, description, price, currency, moq, unit, leadTimeDays, photo } = body;
    const product = {
      ...(existing ?? {
        unitsSold: 0,
        reviews: 0,
        discountPercent: 0,
        art: 'warehouse',
        ...offerFrom(suppliers.find((s) => s.id === user.supplierId) ?? suppliers[0]),
      }),
      id: existing?.id ?? `p-${settings.count + ++created}`,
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
      headline: existing?.name === name.trim() ? existing.headline : undefined,
      samplePrice: round(price * 1.3),
      tiers: tiersFor(price, moq),
      minPrice: tiersFor(price, moq).at(-1).unitPrice,
    };
    db.catalogue = existing
      ? db.catalogue.map((p) => (p.id === product.id ? product : p))
      : [product, ...db.catalogue];
    return ok(detail(product), existing ? 200 : 201);
  }

  return function handle({ method, url, authorization, body }) {
    const { pathname, searchParams } = new URL(url, 'http://mock');
    const user = userFor(authorization);
    const match = (pattern) => pattern.exec(pathname)?.[1];

    if (method === 'POST' && pathname === '/api/session') {
      const found = users.find((u) => u.email === body?.email && u.password === body?.password);
      return found
        ? ok(session(found))
        : error(401, 'bad_credentials', 'Email or password is incorrect.');
    }
    if (method === 'POST' && pathname === '/api/users') return register(body);
    if (method === 'GET' && pathname === '/api/home') return home();

    if (method === 'GET' && pathname === '/api/suppliers') return ok(suppliers.map(publicSupplier));
    const verifyId = match(/^\/api\/suppliers\/([^/]+)\/verification$/);
    if (method === 'POST' && verifyId) {
      if (user?.role !== 'admin') return error(403, 'forbidden', 'Only administrators can verify.');
      const supplier = suppliers.find((s) => s.id === verifyId);
      if (!supplier) return error(404, 'not_found', 'Supplier not found.');
      supplier.verified = !!body?.verified;
      for (const product of db.catalogue)
        if (product.supplierId === verifyId) product.verified = supplier.verified;
      return ok(publicSupplier(supplier));
    }
    const supplierId = match(/^\/api\/suppliers\/([^/]+)$/);
    if (method === 'GET' && supplierId) {
      const supplier = suppliers.find((s) => s.id === supplierId);
      return supplier
        ? ok(publicSupplier(supplier))
        : error(404, 'not_found', 'Supplier not found.');
    }

    if (/^\/api\/(rfqs|orders|conversations)(\/|$)/.test(pathname)) {
      if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
      const request = { method, pathname, user, body };
      if (pathname.startsWith('/api/rfqs')) return trade.handleRfqs(request);
      if (pathname.startsWith('/api/orders')) return trade.handleOrders(request);
      return trade.handleConversations(request);
    }

    const id = match(/^\/api\/products\/([^/]+)$/);
    if (method === 'GET' && pathname === '/api/products') return list(searchParams);
    if (method === 'GET' && id) {
      const product = db.catalogue.find((p) => p.id === id);
      return product ? ok(detail(product)) : error(404, 'not_found', 'Product not found.');
    }
    if (method === 'POST' && pathname === '/api/products') return saveProduct(user, null, body);
    if (method === 'PUT' && id) return saveProduct(user, id, body);

    return error(404, 'not_found', 'Unknown endpoint.');
  };
}
