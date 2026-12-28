import { Controller, Get, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { CoreModule } from './common/core.module.js';
import { Db } from './db/db.js';
import { TradeModule } from './trade/trade.module.js';

/** For load balancers: is this instance able to reach its database? */
@Controller('health')
class HealthController {
  constructor(private readonly db: Db) {}

  @Get()
  async health() {
    await this.db.query('SELECT 1');
    return { status: 'ok' };
  }
}

@Module({
  imports: [CoreModule, AuthModule, CatalogModule, TradeModule],
  controllers: [HealthController],
})
export class AppModule {}
