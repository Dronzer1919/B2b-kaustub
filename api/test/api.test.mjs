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

test('repeated sign-in attempts are slowed down', async () => {
  const body = { email: 'buyer@example.com', password: 'wrong-password' };
  let status = 0;
  for (let i = 0; i < 20 && status !== 429; i++) status = (await call('POST', '/api/session', { body })).status;
  assert.equal(status, 429);
});
