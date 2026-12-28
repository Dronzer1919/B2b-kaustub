import { Global, Module } from '@nestjs/common';
import { Db } from '../db/db.js';
import { Cache } from './cache.js';

@Global()
@Module({ providers: [Db, Cache], exports: [Db, Cache] })
export class CoreModule {}
