import { mkdir, readFile } from 'node:fs/promises';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import pg from 'pg';
import { config } from '../config.js';

export interface Queryable {
  query<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
}

interface Driver extends Queryable {
  exec(sql: string): Promise<void>;
  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** A PostgreSQL server when DATABASE_URL is set; otherwise PostgreSQL embedded in this process. */
async function connect(): Promise<Driver> {
  if (config.databaseUrl) {
    const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 20 });
    const on = (client: pg.Pool | pg.PoolClient): Queryable => ({
      query: async (sql, params) => (await client.query(sql, params)).rows,
    });
    return {
      ...on(pool),
      exec: async (sql) => void (await pool.query(sql)),
      async transaction(work) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await work(on(client));
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { pg_trgm } = await import('@electric-sql/pglite/contrib/pg_trgm');
  await mkdir(config.dataDir, { recursive: true });
  const lite = await PGlite.create(config.dataDir, { extensions: { pg_trgm } });
  const on = (client: Pick<typeof lite, 'query'>): Queryable => ({
    query: async <T>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows,
  });
  return {
    ...on(lite),
    exec: async (sql) => void (await lite.exec(sql)),
    transaction: (work) => lite.transaction((tx) => work(on(tx))),
    close: () => lite.close(),
  };
}

@Injectable()
export class Db implements Queryable, OnModuleInit, OnModuleDestroy {
  private driver!: Driver;

  async onModuleInit(): Promise<void> {
    this.driver = await connect();
    await this.driver.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  }

  onModuleDestroy(): Promise<void> {
    return this.driver.close();
  }

  query<T = any>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.driver.query<T>(sql, params);
  }

  async one<T = any>(sql: string, params?: unknown[]): Promise<T | undefined> {
    return (await this.query<T>(sql, params))[0];
  }

  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.driver.transaction(work);
  }

  /** Readable ids such as o-12, unique across every server instance. */
  async id(prefix: string, on: Queryable = this): Promise<string> {
    const [row] = await on.query<{ n: string }>(`SELECT nextval('ids') AS n`);
    return `${prefix}-${row!.n}`;
  }
}
