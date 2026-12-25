// The one mock of contract/openapi.yaml, used by the local server and by unit tests.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const seed = JSON.parse(readFileSync(resolve(process.cwd(), 'contract/examples/seed.json'), 'utf8'));

/**
 * `demo` gives listings believable prices and minimum orders for people to look at. Tests use the
 * default, where both follow from the product number and so can be asserted.
 */
export function createMockApi({ demo = false } = {}) {
  const round = (value) => Math.round(value * 100) / 100;
  const supplierById = new Map(seed.suppliers.map((s) => [s.id, s]));
  const byCategory = (category) => seed.suppliers.filter((s) => s.category === category);
  const tiersFor = (price, moq) => [
    { minQty: moq, unitPrice: price },
    { minQty: moq * 5, unitPrice: round(price * 0.96) },
    { minQty: moq * 20, unitPrice: round(price * 0.91) },
  ];
  const offerFrom = (supplier) => ({
    supplierId: supplier.id,
    supplierName: supplier.name,
    supplierCountry: supplier.country,
    verified: supplier.verified,
    supplierYears: supplier.years,
    rating: supplier.rating,
    shipsTo: supplier.shipsTo,
  });

  let products = Array.from({ length: seed.count }, (_, index) => {
    const n = index + 1;
    const template = seed.templates[index % seed.templates.length];
    const turn = Math.floor(index / seed.templates.length);
    const item = template.items[turn % template.items.length];
    const suppliers = byCategory(template.category);
    const { demoPrice, demoMoq, ...listing } = item;
    // Repeats of one type differ a little in price.
    const price = demo ? round(demoPrice * (1 + (Math.floor(turn / 36) % 7) * 0.03)) : n + 10;
    const moq = demo ? demoMoq : (index % 5) * 10 + 10;
    return {
      id: `p-${n}`,
      name: `Product ${n}`,
      category: template.category,
      price,
      minPrice: tiersFor(price, moq).at(-1).unitPrice,
      currency: seed.currency,
      moq,
      ...listing,
      unitsSold: ((n * 137) % 4800) + 40,
      reviews: ((n * 31) % 220) + 3,
      tiers: tiersFor(price, moq),
      ...offerFrom(suppliers[turn % suppliers.length]),
      leadTimeDays: (index % 14) + 1,
      ownerId: n <= 3 ? 'u-supplier' : null,
      photo: null,
    };
  });
  const rfqs = [];
  const orders = [];
  let created = 0;

  const error = (status, code, message, fields) => ({
    status,
    body: fields ? { code, message, fields } : { code, message },
  });

  const summary = ({ description, ownerId, photo, tiers, attributes, unitPrice, ...rest }) => rest;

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

  const sorters = {
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    leadTime: (a, b) => a.leadTimeDays - b.leadTimeDays,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0),
    popular: (a, b) => (b.unitsSold ?? 0) - (a.unitsSold ?? 0),
  };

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
    const matches = products.filter(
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
    return {
      status: 200,
      body: {
        items: matches.slice(start, end).map(summary),
        nextCursor: end < matches.length ? String(end) : null,
        total: matches.length,
      },
    };
  }

  const publicSupplier = ({ category, ...supplier }) => ({
    ...supplier,
    productCount: products.filter((p) => p.supplierId === supplier.id).length,
  });

  const unitPriceFor = (product, quantity) =>
    product.tiers.reduce(
      (price, tier) => (quantity >= tier.minQty ? tier.unitPrice : price),
      product.price,
    );

  function lineProblem(product, quantity, destination) {
    if (!product) return 'A product in the request no longer exists.';
    if (!Number.isInteger(quantity) || quantity < product.moq)
      return `${product.name}: the minimum order is ${product.moq} ${product.unit}.`;
    if (!product.shipsTo?.includes(destination))
      return `${product.name} cannot be shipped to ${destination || 'that destination'}.`;
    return null;
  }

  function placeOrder(user, destination, lines, createdAt = new Date().toISOString()) {
    const priced = lines.map(({ product, quantity, unitPrice }) => ({
      productId: product.id,
      name: product.headline ? `${product.headline} (${product.name})` : product.name,
      quantity,
      unit: product.unit,
      unitPrice,
      supplierName: product.supplierName,
    }));
    const order = {
      id: `o-${orders.length + 1}`,
      buyerId: user.id,
      createdAt,
      destination,
      currency: seed.currency,
      total: round(priced.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0)),
      status: 'placed',
      lines: priced,
    };
    orders.unshift(order);
    return order;
  }

  const publicOrder = ({ buyerId, ...order }) => order;
  const publicRfq = ({ buyerId, ownerId, ...rfq }) => rfq;

  function trade({ method, pathname, user, body }) {
    if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
    const buyerOnly = () =>
      user.role !== 'buyer' && error(403, 'forbidden', 'Only buyer accounts can do this.');

    if (pathname === '/api/orders') {
      if (method === 'GET')
        return { status: 200, body: orders.filter((o) => o.buyerId === user.id).map(publicOrder) };
      const denied = buyerOnly();
      if (denied) return denied;
      if (!body?.lines?.length) return error(422, 'invalid', 'The cart is empty.');
      // Price, MOQ and destination are checked again here, never trusted from the client.
      const lines = body.lines.map(({ productId, quantity }) => {
        const product = products.find((p) => p.id === productId);
        const problem = lineProblem(product, quantity, body.destination);
        return { product, quantity, problem };
      });
      const problem = lines.find((line) => line.problem)?.problem;
      if (problem) return error(422, 'invalid', problem);
      const priced = lines.map((l) => ({ ...l, unitPrice: unitPriceFor(l.product, l.quantity) }));
      return { status: 201, body: publicOrder(placeOrder(user, body.destination, priced)) };
    }

    if (pathname === '/api/rfqs') {
      if (method === 'GET') {
        const mine = rfqs.filter((r) =>
          user.role === 'buyer' ? r.buyerId === user.id : r.ownerId === user.id,
        );
        return { status: 200, body: mine.map(publicRfq) };
      }
      const denied = buyerOnly();
      if (denied) return denied;
      const product = products.find((p) => p.id === body?.productId);
      const problem = lineProblem(product, body?.quantity, body?.destination);
      if (problem) return error(422, 'invalid', problem);
      const rfq = {
        id: `r-${rfqs.length + 1}`,
        buyerId: user.id,
        ownerId: product.ownerId,
        createdAt: new Date().toISOString(),
        productId: product.id,
        productName: product.headline ? `${product.headline} (${product.name})` : product.name,
        quantity: body.quantity,
        unit: product.unit,
        destination: body.destination,
        targetDate: body.targetDate || null,
        message: String(body.message ?? '').slice(0, 500),
        status: 'open',
        buyerName: user.name,
        supplierName: product.supplierName,
        quote: null,
      };
      // Suppliers without a demo account answer at once with a sample quote.
      if (!product.ownerId) {
        rfq.status = 'quoted';
        rfq.quote = quoteFor(
          round(unitPriceFor(product, body.quantity) * 0.98),
          product.leadTimeDays,
          'Sample quote. Ex-works; freight, duties and taxes excluded.',
        );
      }
      rfqs.unshift(rfq);
      return { status: 201, body: publicRfq(rfq) };
    }

    const [, rfqId, action] = /^\/api\/rfqs\/([^/]+)\/(quote|accept)$/.exec(pathname) ?? [];
    const rfq = rfqs.find((r) => r.id === rfqId);
    if (method !== 'POST' || !rfq) return error(404, 'not_found', 'Request not found.');

    if (action === 'quote') {
      if (rfq.ownerId !== user.id)
        return error(403, 'forbidden', 'You can only quote requests for your own products.');
      if (rfq.status === 'accepted') return error(422, 'invalid', 'This quote was accepted.');
      const terms = String(body?.terms ?? '').trim();
      if (!(body?.unitPrice >= 0.01) || !Number.isInteger(body?.leadTimeDays) || !terms)
        return error(422, 'invalid', 'Enter a price, lead time and terms.');
      rfq.status = 'quoted';
      rfq.quote = quoteFor(body.unitPrice, body.leadTimeDays, terms.slice(0, 300));
      return { status: 200, body: publicRfq(rfq) };
    }

    if (rfq.buyerId !== user.id) return error(403, 'forbidden', 'This is not your request.');
    if (rfq.status !== 'quoted') return error(422, 'invalid', 'There is no quote to accept.');
    const product = products.find((p) => p.id === rfq.productId);
    rfq.status = 'accepted';
    const order = placeOrder(user, rfq.destination, [
      { product, quantity: rfq.quantity, unitPrice: rfq.quote.unitPrice },
    ]);
    return { status: 201, body: publicOrder(order) };
  }

  function quoteFor(unitPrice, leadTimeDays, terms) {
    const validUntil = new Date(Date.now() + 14 * 86_400_000).toISOString();
    return { unitPrice, currency: seed.currency, leadTimeDays, terms, validUntil };
  }

  // Sample requests and orders of the demo buyer, so those screens start with content.
  const buyer = seed.users.find((user) => user.role === 'buyer');
  const find = (id) => products.find((p) => p.id === id);
  const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

  for (const request of [...(seed.requests ?? [])].reverse()) {
    const product = find(request.productId);
    const { quote } = request;
    rfqs.unshift({
      id: `r-${rfqs.length + 1}`,
      buyerId: buyer.id,
      ownerId: product.ownerId,
      createdAt: daysAgo(request.daysAgo),
      productId: product.id,
      productName: `${product.headline} (${product.name})`,
      quantity: request.quantity,
      unit: product.unit,
      destination: request.destination,
      targetDate: null,
      message: request.message,
      status: quote ? 'quoted' : 'open',
      buyerName: buyer.name,
      supplierName: product.supplierName,
      quote: quote
        ? quoteFor(
            round(unitPriceFor(product, request.quantity) * (1 - quote.discount)),
            product.leadTimeDays,
            quote.terms,
          )
        : null,
    });
  }
  for (const order of [...(seed.orders ?? [])].reverse()) {
    const lines = order.lines.map(({ productId, quantity }) => {
      const product = find(productId);
      return { product, quantity, unitPrice: unitPriceFor(product, quantity) };
    });
    placeOrder(buyer, order.destination, lines, daysAgo(order.daysAgo));
  }

  return function handle({ method, url, authorization, body }) {
    const { pathname, searchParams } = new URL(url, 'http://mock');

    if (method === 'POST' && pathname === '/api/session') {
      const user = seed.users.find((u) => u.email === body?.email && u.password === body?.password);
      if (!user) return error(401, 'bad_credentials', 'Email or password is incorrect.');
      const { password, ...publicUser } = user;
      return { status: 200, body: { token: `token-${user.id}`, user: publicUser } };
    }

    if (method === 'GET' && pathname === '/api/suppliers')
      return { status: 200, body: seed.suppliers.map(publicSupplier) };
    const supplierId = /^\/api\/suppliers\/([^/]+)$/.exec(pathname)?.[1];
    if (method === 'GET' && supplierId) {
      const supplier = supplierById.get(supplierId);
      return supplier
        ? { status: 200, body: publicSupplier(supplier) }
        : error(404, 'not_found', 'Supplier not found.');
    }
    if (/^\/api\/(rfqs|orders)(\/|$)/.test(pathname))
      return trade({ method, pathname, user: userFor(authorization), body });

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
        ...(existing
          ? {
              headline: existing.name === name.trim() ? existing.headline : undefined,
              art: existing.art,
              attributes: existing.attributes,
              ...offerFrom(supplierById.get(existing.supplierId) ?? seed.suppliers[0]),
            }
          : { ...offerFrom(seed.suppliers[0]), supplierName: user.name, verified: false }),
        tiers: tiersFor(price, moq),
        minPrice: tiersFor(price, moq).at(-1).unitPrice,
        subcategory: existing?.subcategory,
      };
      if (!existing) delete product.supplierId;
      products = existing
        ? products.map((p) => (p.id === product.id ? product : p))
        : [product, ...products];
      return { status: creating ? 201 : 200, body: product };
    }

    return error(404, 'not_found', 'Unknown endpoint.');
  };
}
