const env = process.env;
const production = env['NODE_ENV'] === 'production';

if (production && (!env['JWT_SECRET'] || !env['DATABASE_URL']))
  throw new Error('Set JWT_SECRET and DATABASE_URL in production.');

export const config = {
  production,
  port: Number(env['PORT']) || 4300,
  databaseUrl: env['DATABASE_URL'],
  dataDir: env['DATA_DIR'] ?? '.data/pg',
  redisUrl: env['REDIS_URL'],
  jwtSecret: env['JWT_SECRET'] ?? 'development-only-secret',
  /** Simulated payments and sample suppliers that answer by themselves. Never in production. */
  demo: !production && env['DEMO'] !== 'false',
  /** A built frontend to serve next to the API (optional). */
  staticDir: env['STATIC_DIR'],
  rateLimit: Number(env['RATE_LIMIT']) || 1000,
  /** Sign-in and registration attempts per minute and address. */
  authRateLimit: Number(env['AUTH_RATE_LIMIT']) || 20,
  /** Set behind a load balancer, so limits apply to the real client address. */
  trustProxy: env['TRUST_PROXY'] === 'true',
};
