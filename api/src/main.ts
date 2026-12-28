import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { ErrorFilter } from './common/errors.js';
import { config } from './config.js';

// The body limit leaves room for a product photo sent as a data URL.
const adapter = new FastifyAdapter({ bodyLimit: 8_000_000, trustProxy: config.trustProxy });
const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);
app.useGlobalFilters(new ErrorFilter());
app.enableShutdownHooks();

// Limits are per instance and per client address.
await app.register(rateLimit as never, {
  global: true,
  max: config.rateLimit,
  timeWindow: '1 minute',
  allowList: (request: { url: string }) => !request.url.startsWith('/api/'),
});

if (config.staticDir) {
  const root = resolve(config.staticDir);
  const index = await readFile(resolve(root, 'index.html'), 'utf8');
  await app.register(fastifyStatic as never, { root, wildcard: false });
  adapter.getInstance().addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?')[0]!;
    // Page addresses of the single-page app all answer with index.html.
    if (request.method === 'GET' && !path.startsWith('/api/') && !path.includes('.') && path !== '/health')
      return reply.type('text/html').send(index);
  });
}

await app.listen(config.port, '0.0.0.0');
new Logger('API').log(
  `Listening on http://localhost:${config.port} with ${config.databaseUrl ? 'PostgreSQL' : 'embedded PostgreSQL'}`,
);
