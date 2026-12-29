// The rules a client must not be able to break. Runs on a throwaway embedded database.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const port = 4398;
const data = mkdtempSync(join(tmpdir(), 'b2b-api-'));
const env = { ...process.env, DATA_DIR: data, PORT: String(port), AUTH_RATE_LIMIT: '12' };
let server;
const tokens = {};

async function call(method, path, { as, body } = {}) {
  const response = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}

const address = { company: 'A', contact: 'B', line1: 'C', city: 'D', postalCode: '1' };
const order = (lines, destination = 'India') =>
  call('POST', '/api/orders', { as: 'buyer', body: { destination, address, lines } });
const act = (as, id, action) => call('POST', `/api/orders/${id}/actions`, { as, body: { action } });

before(async () => {
  execFileSync(process.execPath, ['dist/db/seed.js'], { env, stdio: 'ignore' });
  server = spawn(process.execPath, ['dist/main.js'], { env, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://localhost:${port}/health`).catch(() => null)) break;
    await new Promise((done) => setTimeout(done, 200));
  }
  for (const role of ['buyer', 'supplier', 'admin']) {
    const body = { email: `${role}@example.com`, password: 'password123' };
    tokens[role] = (await call('POST', '/api/session', { body })).body.token;
  }
});

after(async () => {
  const stopped = new Promise((done) => server.once('exit', done));
  server.kill();
  await stopped;
  rmSync(data, { recursive: true, force: true });
});

test('trade data needs a valid token', async () => {
  assert.equal((await call('GET', '/api/orders')).status, 401);
  tokens.forged = `${tokens.admin.slice(0, -4)}AAAA`;
  assert.equal((await call('GET', '/api/orders', { as: 'forged' })).status, 401);
});

test('minimum order and destination are checked on the server', async () => {
  assert.equal((await order([{ productId: 'p-1', quantity: 1 }])).status, 422);
  assert.equal((await order([{ productId: 'p-1', quantity: 5 }], 'Atlantis')).status, 422);
});

test('the price comes from the server, and an order is paid only once', async () => {
  const created = await order([{ productId: 'p-1', quantity: 25, unitPrice: 0.01 }]);
  assert.equal(created.status, 201);
  const [{ id, lines }] = created.body;
  assert.ok(lines[0].unitPrice > 1);
  const both = await Promise.all([act('buyer', id, 'pay'), act('buyer', id, 'pay')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 422]);
});

test('only the right role can move an order on', async () => {
  const [{ id }] = (await order([{ productId: 'p-1', quantity: 5 }])).body;
  assert.equal((await act('supplier', id, 'confirm')).status, 422);
  assert.equal((await act('buyer', id, 'payout')).status, 422);
  assert.equal((await call('POST', '/api/suppliers/s-1/verification', { as: 'buyer', body: { verified: false } })).status, 403);
});

test('a supplier sees no competitor quotes', async () => {
  const body = { title: 'Scanners', category: 'electronics', quantity: 50, destination: 'India', message: '' };
  const { id, quotes } = (await call('POST', '/api/rfqs', { as: 'buyer', body })).body;
  assert.ok(quotes.length > 1);
  const seen = (await call('GET', '/api/rfqs', { as: 'supplier' })).body.find((r) => r.id === id);
  assert.deepEqual(seen.quotes, []);
});

test('search treats wildcards and quotes as text', async () => {
  assert.equal((await call('GET', '/api/products?q=%25')).body.total, 0);
  assert.equal((await call('GET', "/api/products?q=' OR 1=1 --")).body.total, 0);
});

test('an administrator adds a user and can suspend them', async () => {
  const body = {
    name: 'New Buyer', company: 'Acme', email: 'new@example.com', password: 'password123',
    role: 'buyer',
  };
  assert.equal((await call('GET', '/api/admin/users', { as: 'buyer' })).status, 403);
  assert.equal((await call('POST', '/api/admin/users', { as: 'supplier', body })).status, 403);
  const created = await call('POST', '/api/admin/users', { as: 'admin', body });
  assert.equal(created.status, 201);
  assert.ok(!('hash' in created.body) && !('password' in created.body));

  const credentials = { email: body.email, password: body.password };
  tokens.fresh = (await call('POST', '/api/session', { body: credentials })).body.token;
  const path = `/api/admin/users/${created.body.id}/status`;
  await call('POST', path, { as: 'admin', body: { status: 'suspended' } });
  // Both the open session and a new sign-in are refused.
  assert.equal((await call('GET', '/api/orders', { as: 'fresh' })).status, 401);
  assert.equal((await call('POST', '/api/session', { body: credentials })).status, 403);

  const list = (await call('GET', '/api/admin/users', { as: 'admin' })).body;
  const self = list.items.find((u) => u.role === 'admin');
  const own = await call('POST', `/api/admin/users/${self.id}/status`, {
    as: 'admin',
    body: { status: 'suspended' },
  });
  assert.equal(own.status, 422);
});

test('a manufacturer uploads documents that only they and admins can see', async () => {
  const path = '/api/suppliers/s-1/documents';
  const content = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 test').toString('base64')}`;
  const body = { name: 'licence.pdf', content };
  assert.equal((await call('GET', path)).status, 401);
  assert.equal((await call('GET', path, { as: 'buyer' })).status, 403);
  const other = { as: 'supplier', body };
  assert.equal((await call('POST', '/api/suppliers/s-2/documents', other)).status, 403);
  const fake = `data:application/pdf;base64,${Buffer.from('<script>').toString('base64')}`;
  const refused = { as: 'supplier', body: { name: 'x.pdf', content: fake } };
  assert.equal((await call('POST', path, refused)).status, 422);

  const saved = await call('POST', path, { as: 'supplier', body });
  assert.equal(saved.status, 201);
  const file = `${path}/${saved.body.id}`;
  assert.equal((await call('GET', file, { as: 'admin' })).body.content, content);
  const removed = await fetch(`http://localhost:${port}${file}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${tokens.supplier}` },
  });
  assert.equal(removed.status, 204);
  assert.deepEqual((await call('GET', path, { as: 'supplier' })).body, []);
});

test('a registered manufacturer is hidden until an administrator approves', async () => {
  const content = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 test').toString('base64')}`;
  const body = {
    contactName: 'Asha', email: 'maker@example.com', password: 'password123',
    paymentMethod: 'upi', documents: [{ name: 'Business licence', content }],
    company: {
      name: 'Self Registered Works', category: 'electronics', country: 'India', city: 'Pune',
      about: 'Test.', capabilities: [], certifications: [], shipsTo: ['India'], years: 2,
      employees: '1-10', factorySize: 50,
    },
  };
  const bare = { ...body, documents: [] };
  assert.equal((await call('POST', '/api/manufacturers/applications', { body: bare })).status, 422);
  const made = await call('POST', '/api/manufacturers/applications', { body });
  assert.equal(made.status, 201);
  tokens.maker = made.body.token;
  const id = made.body.user.supplierId;
  assert.equal((await call('GET', `/api/suppliers/${id}`)).status, 404);
  assert.equal((await call('GET', '/api/suppliers?q=self%20registered')).body.total, 0);
  assert.equal((await call('GET', '/api/manufacturers/application', { as: 'maker' })).body.status, 'pending');
  assert.equal((await call('POST', '/api/products', { as: 'maker', body: {} })).status, 403);
  assert.equal((await call('GET', `/api/suppliers/${id}/documents`, { as: 'maker' })).body.length, 1);

  assert.equal((await call('GET', '/api/admin/applications', { as: 'maker' })).status, 403);
  const [waiting] = (await call('GET', '/api/admin/applications', { as: 'admin' })).body;
  assert.equal(waiting.id, id);
  const approved = await fetch(`http://localhost:${port}/api/admin/applications/${id}/approve`, {
    method: 'POST',
    headers: { authorization: `Bearer ${tokens.admin}` },
  });
  assert.equal(approved.status, 204);
  assert.equal((await call('GET', `/api/suppliers/${id}`)).body.verified, true);
});

test('the demo manufacturer adds one company to the existing sign-in', async () => {
  const credentials = { email: 'manufacturer@example.com', password: 'password123' };
  tokens.demo = (await call('POST', '/api/session', { body: credentials })).body.token;
  const content = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 test').toString('base64')}`;
  const body = {
    paymentMethod: 'card', documents: [{ name: 'Licence', content }],
    company: {
      name: 'Demo Login Works', category: 'electronics', country: 'India', city: 'Pune',
      about: 'Test.', capabilities: [], certifications: [], shipsTo: ['India'], years: 1,
      employees: '1-10', factorySize: 10,
    },
  };
  const path = '/api/manufacturers/onboarding';
  assert.equal((await call('POST', path, { as: 'buyer', body })).status, 403);
  const made = await call('POST', path, { as: 'demo', body });
  assert.equal(made.status, 201);
  assert.ok(made.body.user.supplierId);
  assert.equal((await call('POST', path, { as: 'demo', body })).status, 403);
});

test('an administrator and a manufacturer can talk, apart from buyer chats', async () => {
  const say = (as, body) => call('POST', '/api/conversations', { as, body });
  assert.equal((await say('supplier', { supplierId: 's-1', text: 'Hello' })).status, 404);
  const started = await say('admin', { supplierId: 's-1', text: 'Please send your licence.' });
  assert.equal(started.status, 201);
  const reply = await say('supplier', { conversationId: started.body.id, text: 'Sent.' });
  assert.deepEqual(reply.body.messages.map((m) => m.from), ['admin', 'supplier']);
  assert.equal(reply.body.buyerName, 'Platform admin');

  const seen = async (as) => (await call('GET', '/api/conversations', { as })).body;
  assert.deepEqual((await seen('admin')).map((c) => c.id), [started.body.id]);
  assert.ok((await seen('buyer')).every((c) => c.id !== started.body.id));
  const [other] = await seen('buyer');
  assert.equal((await say('admin', { conversationId: other.id, text: 'x' })).status, 404);
});

test('only the manufacturer itself or an administrator edits its details', async () => {
  const path = '/api/suppliers/s-1/details';
  assert.equal((await call('GET', path, { as: 'buyer' })).status, 403);
  const other = await call('GET', '/api/suppliers/s-2/details', { as: 'supplier' });
  assert.equal(other.status, 403);
  const before = (await call('GET', path, { as: 'supplier' })).body;

  const city = { ...before, city: 'Mysuru' };
  assert.equal((await call('PUT', path, { as: 'supplier', body: city })).body.city, 'Mysuru');
  assert.equal((await call('GET', '/api/suppliers/s-1')).body.verified, true);
  const taken = { ...before, name: 'Sample Foods Ltd' };
  assert.equal((await call('PUT', path, { as: 'supplier', body: taken })).status, 422);

  const renamed = { ...city, name: 'Renamed Electronics' };
  await call('PUT', path, { as: 'supplier', body: renamed });
  const listed = (await call('GET', '/api/suppliers/s-1')).body;
  assert.equal(listed.name, 'Renamed Electronics');
  assert.equal(listed.verified, false);
  await call('PUT', path, { as: 'admin', body: before });
  await call('POST', '/api/suppliers/s-1/verification', { as: 'admin', body: { verified: true } });
});

test('repeated sign-in attempts are slowed down', async () => {
  const body = { email: 'buyer@example.com', password: 'wrong-password' };
  let status = 0;
  for (let i = 0; i < 20 && status !== 429; i++) status = (await call('POST', '/api/session', { body })).status;
  assert.equal(status, 429);
});

test('only an administrator adds a manufacturer, and it lists first', async () => {
  const body = {
    name: 'New Maker', category: 'electronics', country: 'India', city: 'Pune', about: 'Test.',
    capabilities: ['OEM'], certifications: [], shipsTo: ['India'], years: 1, employees: '1-10',
    factorySize: 100,
  };
  assert.equal((await call('POST', '/api/suppliers', { as: 'buyer', body })).status, 403);
  assert.equal((await call('POST', '/api/suppliers', { as: 'admin', body: {} })).status, 422);
  const created = await call('POST', '/api/suppliers', { as: 'admin', body });
  assert.equal(created.status, 201);
  assert.equal((await call('POST', '/api/suppliers', { as: 'admin', body })).status, 422);

  const first = (await call('GET', '/api/suppliers?limit=2')).body;
  assert.equal(first.items[0].id, created.body.id);
  const next = (await call('GET', `/api/suppliers?limit=2&cursor=${first.nextCursor}`)).body;
  assert.ok(!next.items.some((s) => first.items.some((f) => f.id === s.id)));
  assert.equal((await call('GET', '/api/suppliers?q=new%20maker')).body.total, 1);
});

test('an administrator adds a product with bulk prices and several images', async () => {
  const image = 'data:image/png;base64,iVBORw0KGgo=';
  const product = {
    supplierId: 's-1', name: 'Bulk widget', category: 'electronics', description: 'Sold in bulk.',
    price: 10, currency: 'USD', moq: 50, unit: 'piece', leadTimeDays: 7,
    photo: image, images: [image, image], priceBreaks: [{ minQty: 250, unitPrice: 9 }],
  };
  const post = (body, as = 'admin') => call('POST', '/api/products', { as, body });

  assert.equal((await post(product, 'buyer')).status, 403);
  const bad = await post({ ...product, supplierId: 'nobody', priceBreaks: [{ minQty: 40, unitPrice: 11 }] });
  assert.equal(bad.status, 422);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['priceBreaks', 'supplierId']);

  const made = await post(product);
  assert.equal(made.status, 201);
  assert.equal(made.body.supplierId, 's-1');
  assert.equal(made.body.images.length, 2);
  assert.deepEqual(made.body.tiers, [{ minQty: 50, unitPrice: 10 }, { minQty: 250, unitPrice: 9 }]);
  const bought = await order([{ productId: made.body.id, quantity: 300 }]);
  assert.equal(bought.body[0].lines[0].unitPrice, 9);
});
