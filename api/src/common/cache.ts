import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { config } from '../config.js';

/**
 * Short-lived cache for public reads. With REDIS_URL all instances share it; without, each process
 * keeps its own copy.
 */
@Injectable()
export class Cache implements OnModuleDestroy {
  private readonly redis = config.redisUrl ? new Redis(config.redisUrl) : null;
  private readonly local = new Map<string, { until: number; value: string }>();

  async remember<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T> {
    const name = `${await this.version()}:${key}`;
    const hit = this.redis ? await this.redis.get(name) : this.read(name);
    if (hit) return JSON.parse(hit) as T;
    const value = await load();
    const json = JSON.stringify(value);
    if (this.redis) await this.redis.set(name, json, 'EX', seconds);
    else {
      // Search terms make unlimited keys, so the oldest one gives way.
      if (this.local.size >= 500) this.local.delete(this.local.keys().next().value!);
      this.local.set(name, { until: Date.now() + seconds * 1000, value: json });
    }
    return value;
  }

  /** Call after any change to products or suppliers. */
  async clear(): Promise<void> {
    if (this.redis) await this.redis.incr('cache:version');
    else this.local.clear();
  }

  onModuleDestroy(): void {
    this.redis?.disconnect();
  }

  private async version(): Promise<string> {
    return this.redis ? ((await this.redis.get('cache:version')) ?? '0') : '0';
  }

  private read(name: string): string | null {
    const entry = this.local.get(name);
    return entry && entry.until > Date.now() ? entry.value : null;
  }
}
