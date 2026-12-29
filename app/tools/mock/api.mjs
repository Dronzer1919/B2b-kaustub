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
    users.find((u) => u.status !== 'suspended' && authorization === `Bearer token-${u.id}`);
  const session = ({ password, status, ...user }) => ({ token: `token-${user.id}`, user });

  const publicSupplier = ({ category, createdAt, status, registration, ...supplier }) => ({
    ...supplier,
    productCount: db.catalogue.filter((p) => p.supplierId === supplier.id).length,
  });

  function listSuppliers(params) {
    const q = (params.get('q') ?? '').trim().toLowerCase();
    const verified = params.get('verified') === 'true';
    const start = Number(params.get('cursor')) || 0;
    const limit = Math.min(Number(params.get('limit')) || 20, 200);
    // Added suppliers come first, newest on top.
    const matches = [
      ...suppliers.filter((s) => s.createdAt).reverse(),
      ...suppliers.filter((s) => !s.createdAt),
    ].filter(
      (s) =>
        s.status !== 'pending' &&
        (!verified || s.verified) &&
        [s.name, s.country, ...s.capabilities].join(' ').toLowerCase().includes(q),
    );
    const end = start + limit;
    return ok({
      items: matches.slice(start, end).map(publicSupplier),
      nextCursor: end < matches.length ? String(end) : null,
      total: matches.length,
    });
  }

  function createSupplier(user, body) {
    if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
    if (user.role !== 'admin')
      return error(403, 'forbidden', 'Only administrators can add manufacturers.');
    const fields = {};
    const value = (key) => String(body?.[key] ?? '').trim();
    for (const key of ['name', 'country', 'city'])
      if (value(key).length < 2) fields[key] = 'Use at least 2 characters.';
    for (const key of ['about', 'employees']) if (!value(key)) fields[key] = 'This is required.';
    if (!['electronics', 'grocery'].includes(value('category')))
      fields.category = 'Choose a category.';
    if (!body?.shipsTo?.length) fields.shipsTo = 'Choose at least one destination.';
    for (const key of ['years', 'factorySize'])
      if (!Number.isInteger(body?.[key]) || body[key] < 0) fields[key] = 'Enter a whole number.';
    if (suppliers.some((s) => s.name.toLowerCase() === value('name').toLowerCase()))
      fields.name = 'A manufacturer with this name already exists.';
    if (Object.keys(fields).length)
      return error(422, 'invalid', 'Check the highlighted fields.', fields);
    const supplier = {
      id: `s-${suppliers.length + 1}`,
      name: value('name'),
      category: value('category'),
      country: value('country'),
      city: value('city'),
      about: value('about'),
      employees: value('employees'),
      years: body.years,
      factorySize: body.factorySize,
      shipsTo: body.shipsTo,
      capabilities: body.capabilities ?? [],
      certifications: body.certifications ?? [],
      verified: false,
      rating: 0,
      reviews: 0,
      responseHours: 24,
      responseRate: 0,
      onTimePercent: 0,
      businessType: 'Manufacturer',
      cover: 'factory',
      createdAt: new Date().toISOString(),
    };
    suppliers.push(supplier);
    return { status: 201, body: publicSupplier(supplier) };
  }

  const adminRow = ({ password, ...user }) => {
    const placed = trade.ordersOf(user.id);
    return {
      ...user,
      status: user.status ?? 'active',
      orders: placed.length,
      paid: round(
        placed
          .filter((o) => !['pending_payment', 'cancelled'].includes(o.status))
          .reduce((sum, o) => sum + o.total, 0),
      ),
    };
  };

  function manageUsers({ method, pathname, params, admin, body }) {
    if (!admin) return error(401, 'unauthenticated', 'Sign in to continue.');
    if (admin.role !== 'admin')
      return error(403, 'forbidden', 'Only administrators can manage users.');

    const id = /^\/api\/admin\/users\/([^/]+)\/status$/.exec(pathname)?.[1];
    if (method === 'POST' && id) {
      const user = users.find((u) => u.id === id);
      if (!['active', 'suspended'].includes(body?.status))
        return error(422, 'invalid', 'Choose a status.');
      if (id === admin.id) return error(422, 'invalid', 'You cannot change your own status.');
      if (!user) return error(404, 'not_found', 'User not found.');
      user.status = body.status;
      return ok(adminRow(user));
    }
    if (pathname !== '/api/admin/users') return error(404, 'not_found', 'Unknown endpoint.');

    if (method === 'GET') {
      const q = (params.get('q') ?? '').trim().toLowerCase();
      const start = Number(params.get('cursor')) || 0;
      const limit = Math.min(Number(params.get('limit')) || 20, 200);
      const matches = [...users]
        .reverse()
        .filter((u) => `${u.name} ${u.email} ${u.company}`.toLowerCase().includes(q));
      const end = start + limit;
      return ok({
        items: matches.slice(start, end).map(adminRow),
        nextCursor: end < matches.length ? String(end) : null,
        total: matches.length,
      });
    }

    const fields = {};
    const value = (key) => String(body?.[key] ?? '').trim();
    if (value('name').length < 2) fields.name = 'Enter a name.';
    if (value('company').length < 2) fields.company = 'Enter a company.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value('email'))) fields.email = 'Enter a valid email.';
    else if (users.some((u) => u.email.toLowerCase() === value('email').toLowerCase()))
      fields.email = 'This email is already registered.';
    if (String(body?.password ?? '').length < 8) fields.password = 'Use at least 8 characters.';
    if (!['buyer', 'supplier', 'admin'].includes(value('role'))) fields.role = 'Choose a role.';
    if (value('role') === 'supplier' && !suppliers.some((s) => s.id === value('supplierId')))
      fields.supplierId = 'Choose a manufacturer.';
    if (Object.keys(fields).length)
      return error(422, 'invalid', 'Check the highlighted fields.', fields);
    const user = {
      id: `u-${users.length + 1}`,
      name: value('name'),
      company: value('company'),
      email: value('email'),
      password: body.password,
      role: value('role'),
      ...(value('role') === 'supplier' ? { supplierId: value('supplierId') } : {}),
    };
    users.push(user);
    return { status: 201, body: adminRow(user) };
  }

  const documents = [];

  function manageDocuments({ method, supplierId, id, user, body }) {
    if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
    if (user.role !== 'admin' && !(user.role === 'supplier' && user.supplierId === supplierId))
      return error(403, 'forbidden', 'These documents belong to another manufacturer.');
    const held = documents.filter((d) => d.supplierId === supplierId);
    const meta = ({ id, name, size, uploadedAt }) => ({ id, name, size, uploadedAt });
    if (id) {
      const found = held.find((d) => d.id === id);
      if (!found) return error(404, 'not_found', 'Document not found.');
      if (method === 'GET') return ok({ name: found.name, content: found.content });
      documents.splice(documents.indexOf(found), 1);
      return { status: 204, body: null };
    }
    if (method === 'GET') return ok(held.map(meta).reverse());
    const match = /^data:(application\/pdf|image\/png|image\/jpeg);base64,(.+)$/.exec(
      body?.content ?? '',
    );
    if (!match) return error(422, 'invalid', 'Choose a PDF, PNG or JPEG file.');
    const size = Math.floor((match[2].replace(/=+$/, '').length * 3) / 4);
    if (size > 5 * 1024 * 1024) return error(422, 'invalid', 'The file is larger than 5 MB.');
    const document = {
      id: `d-${++created}`,
      supplierId,
      name: String(body.name).slice(0, 120),
      size,
      uploadedAt: new Date().toISOString(),
      content: body.content,
    };
    documents.push(document);
    return { status: 201, body: meta(document) };
  }

  const FEE = { amount: 99, currency: 'USD' };

  function submitApplication(body, account) {
    const email = account?.email ?? String(body?.email ?? '').trim();
    const contactName = account?.name ?? String(body?.contactName ?? '').trim();
    const given = body?.documents ?? [];
    const fields = {};
    if (!account && contactName.length < 2) fields.contactName = 'Enter your name.';
    if (!account && users.some((u) => u.email.toLowerCase() === email.toLowerCase()))
      fields.email = 'This email is already registered.';
    if (!account && String(body?.password ?? '').length < 8)
      fields.password = 'Use at least 8 characters.';
    if (!given.length || given.length > 5 || given.some((d) => !String(d.name ?? '').trim()))
      fields.documents = 'Add 1 to 5 documents, each with a name.';
    if (!['card', 'bank', 'upi'].includes(body?.paymentMethod))
      fields.paymentMethod = 'Choose a payment method.';
    if (Object.keys(fields).length)
      return error(422, 'invalid', 'Check the highlighted fields.', fields);

    // The company details follow the same rules as the administrator's form.
    const made = createSupplier({ role: 'admin' }, body.company);
    if (made.status !== 201) return made;
    const supplier = suppliers.find((s) => s.id === made.body.id);
    supplier.status = 'pending';
    supplier.registration = {
      contactName,
      email,
      fee: FEE.amount,
      currency: FEE.currency,
      method: body.paymentMethod,
      reference: `DEMO-${supplier.id.toUpperCase()}`,
    };
    const user = account ?? {
      id: `u-${users.length + 1}`,
      name: contactName,
      email,
      password: body.password,
      role: 'supplier',
    };
    Object.assign(user, { company: supplier.name, supplierId: supplier.id });
    if (!account) users.push(user);
    for (const d of given)
      manageDocuments({ method: 'POST', supplierId: supplier.id, user, body: d });
    return ok(session(user), 201);
  }

  function manageApplications({ method, pathname, user }) {
    if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
    if (pathname === '/api/manufacturers/application') {
      const own = suppliers.find((s) => s.id === user.supplierId);
      return own
        ? ok({ status: own.status ?? 'approved' })
        : error(403, 'forbidden', 'Only supplier accounts have an application.');
    }
    if (user.role !== 'admin')
      return error(403, 'forbidden', 'Only administrators can approve manufacturers.');
    const pending = suppliers.filter((s) => s.status === 'pending');
    if (method === 'GET')
      return ok(
        pending.map(({ id, name, country, city, registration }) => ({
          id,
          name,
          country,
          city,
          ...registration,
        })),
      );
    const id = /^\/api\/admin\/applications\/([^/]+)\/approve$/.exec(pathname)?.[1];
    const found = pending.find((s) => s.id === id);
    if (!found) return error(404, 'not_found', 'There is no pending application.');
    found.status = 'approved';
    found.verified = true;
    found.createdAt = new Date().toISOString();
    return { status: 204, body: null };
  }

  const EDITABLE = [
    'name', 'category', 'country', 'city', 'about', 'employees', 'shipsTo', 'years',
    'factorySize', 'capabilities', 'certifications',
  ];

  function supplierDetails({ method, id, user, body }) {
    if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
    if (user.role !== 'admin' && !(user.role === 'supplier' && user.supplierId === id))
      return error(403, 'forbidden', 'You can only edit your own company.');
    const supplier = suppliers.find((s) => s.id === id);
    if (!supplier) return error(404, 'not_found', 'Supplier not found.');
    const details = () => Object.fromEntries(EDITABLE.map((key) => [key, supplier[key]]));
    if (method === 'GET') return ok(details());

    const name = String(body?.name ?? '').trim();
    const fields = {};
    if (name.length < 2) fields.name = 'Use at least 2 characters.';
    if (suppliers.some((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase()))
      fields.name = 'A manufacturer with this name already exists.';
    if (!body?.shipsTo?.length) fields.shipsTo = 'Choose at least one destination.';
    if (Object.keys(fields).length)
      return error(422, 'invalid', 'Check the highlighted fields.', fields);
    if (user.role !== 'admin' && (name !== supplier.name || body.country !== supplier.country))
      supplier.verified = false;
    for (const key of EDITABLE) supplier[key] = body[key];
    supplier.name = name;
    for (const account of users) if (account.supplierId === id) account.company = name;
    for (const product of db.catalogue)
      if (product.supplierId === id)
        Object.assign(product, {
          supplierName: name,
          supplierCountry: supplier.country,
          shipsTo: supplier.shipsTo,
          verified: supplier.verified,
        });
    return ok(details());
  }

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
    images: product.images?.length ? product.images : product.photo ? [product.photo] : product.art ? (db.images[product.art] ?? [product.art]) : [],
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
    const admin = user.role === 'admin';
    if (!admin && user.role !== 'supplier')
      return error(403, 'forbidden', 'Only supplier accounts can manage products.');
    if (!admin && !user.supplierId)
      return error(403, 'forbidden', 'Register your company first.');
    if (!admin && suppliers.find((s) => s.id === user.supplierId)?.status === 'pending')
      return error(403, 'forbidden', 'Your registration is waiting for approval.');
    const existing = id ? db.catalogue.find((p) => p.id === id) : null;
    if (id && !existing) return error(404, 'not_found', 'Product not found.');
    if (existing && !admin && existing.supplierId !== user.supplierId)
      return error(403, 'forbidden', 'You can only edit your own products.');
    const supplier = suppliers.find(
      (s) => s.id === (existing?.supplierId ?? (admin ? body?.supplierId : user.supplierId)),
    );
    const images = body?.images ?? (body?.photo ? [body.photo] : []);
    const fields = validate({ ...body, id: existing?.id }) ?? {};
    if (images.length > 6) fields.images = 'Add at most 6 images.';
    const breaks = body?.priceBreaks;
    let last = { minQty: body?.moq, unitPrice: body?.price };
    for (const next of breaks ?? []) {
      if (!(Number.isInteger(next.minQty) && next.minQty > last.minQty))
        fields.priceBreaks ??= 'Each quantity must be higher than the one before it and the MOQ.';
      else if (!(next.unitPrice >= 0.01 && next.unitPrice < last.unitPrice))
        fields.priceBreaks ??= 'Each bulk price must be lower than the one before it.';
      last = next;
    }
    if (!existing && (!supplier || supplier.status === 'pending'))
      fields.supplierId = 'Choose a manufacturer.';
    if (Object.keys(fields).length)
      return error(422, 'invalid', 'Check the highlighted fields.', fields);

    const { name, category, description, price, currency, moq, unit, leadTimeDays } = body;
    const tiers = breaks ? [{ minQty: moq, unitPrice: price }, ...breaks] : tiersFor(price, moq);
    const product = {
      ...(existing ?? {
        unitsSold: 0,
        reviews: 0,
        discountPercent: 0,
        art: 'warehouse',
        ...offerFrom(supplier),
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
      photo: images[0] ?? null,
      images,
      ownerId: existing
        ? existing.ownerId
        : admin
          ? (users.find((u) => u.role === 'supplier' && u.supplierId === supplier.id)?.id ?? null)
          : user.id,
      headline: existing?.name === name.trim() ? existing.headline : undefined,
      samplePrice: round(price * 1.3),
      tiers,
      minPrice: tiers.at(-1).unitPrice,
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
      if (found?.status === 'suspended')
        return error(403, 'suspended', 'This account is suspended.');
      return found
        ? ok(session(found))
        : error(401, 'bad_credentials', 'Email or password is incorrect.');
    }
    if (method === 'POST' && pathname === '/api/users') return register(body);
    if (method === 'GET' && pathname === '/api/manufacturers/fee') return ok(FEE);
    if (method === 'POST' && pathname === '/api/manufacturers/applications')
      return submitApplication(body);
    if (method === 'POST' && pathname === '/api/manufacturers/onboarding') {
      if (!user) return error(401, 'unauthenticated', 'Sign in to continue.');
      if (user.role !== 'supplier' || user.supplierId)
        return error(403, 'forbidden', 'This account cannot register a company.');
      return submitApplication(body, user);
    }
    if (
      pathname === '/api/manufacturers/application' ||
      pathname.startsWith('/api/admin/applications')
    )
      return manageApplications({ method, pathname, user });
    if (pathname.startsWith('/api/admin/users'))
      return manageUsers({ method, pathname, params: searchParams, admin: user, body });
    if (method === 'GET' && pathname === '/api/home') return home();

    if (method === 'GET' && pathname === '/api/suppliers') return listSuppliers(searchParams);
    if (method === 'POST' && pathname === '/api/suppliers') return createSupplier(user, body);
    const files = /^\/api\/suppliers\/([^/]+)\/documents(?:\/([^/]+))?$/.exec(pathname);
    if (files)
      return manageDocuments({ method, supplierId: files[1], id: files[2], user, body });
    const editing = match(/^\/api\/suppliers\/([^/]+)\/details$/);
    if (editing) return supplierDetails({ method, id: editing, user, body });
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
      const supplier = suppliers.find((s) => s.id === supplierId && s.status !== 'pending');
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
