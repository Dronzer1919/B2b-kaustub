// Serves the production build with compression and answers /api from the example data.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { createMockApi } from './api.mjs';

const root = resolve('dist/app/browser');
const port = Number(process.env.PORT) || 4300;
const api = createMockApi({ demo: process.argv.includes('--demo') });
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
};

// Static files are compressed once, so a request never blocks the others.
const compressed = new Map();

function compress(encoding, content, key) {
  const id = `${encoding}:${key}`;
  if (key && compressed.has(id)) return compressed.get(id);
  const result = encoding === 'br' ? brotliCompressSync(content) : gzipSync(content);
  if (key) compressed.set(id, result);
  return result;
}

function send(req, res, status, type, content, cache, key) {
  const accept = req.headers['accept-encoding'] ?? '';
  const headers = { 'content-type': type, 'cache-control': cache, vary: 'accept-encoding' };
  // Photos are already compressed.
  const encoding = type !== 'image/jpeg' && ['br', 'gzip'].find((name) => accept.includes(name));
  if (encoding) {
    content = compress(encoding, content, key);
    headers['content-encoding'] = encoding;
  }
  res.writeHead(status, headers).end(content);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8_000_000) throw new Error('Body too large');
    chunks.push(chunk);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
}

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://mock');
    if (pathname.startsWith('/api/')) {
      const result = api({
        method: req.method,
        url: req.url,
        authorization: req.headers.authorization,
        body: await readBody(req),
      });
      return send(req, res, result.status, types['.json'], JSON.stringify(result.body), 'no-store');
    }

    let file = normalize(join(root, decodeURIComponent(pathname)));
    if (!file.startsWith(root + sep) || !extname(file)) file = join(root, 'index.html');
    const content = await readFile(file).catch(() => null);
    if (content === null) return send(req, res, 404, types['.txt'], 'Not found', 'no-store');
    const hashed = /-[A-Za-z0-9_]{8}\.(js|css)$/.test(file);
    const cache = hashed ? 'public, max-age=31536000, immutable' : 'no-cache';
    send(req, res, 200, types[extname(file)] ?? 'application/octet-stream', content, cache, file);
  } catch {
    send(req, res, 400, types['.txt'], 'Bad request', 'no-store');
  }
}).listen(port, () => console.log(`Serving on http://localhost:${port}`));
