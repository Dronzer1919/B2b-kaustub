import {
  Body as Payload,
  Controller,
  Get,
  HttpCode,
  Module,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, CurrentUser, User } from '../auth/auth.guard.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { Body } from '../common/input.js';
import { MessagesService } from './messages.service.js';
import { OrdersService } from './orders.service.js';
import { RfqsService } from './rfqs.service.js';

@Controller('api')
@UseGuards(AuthGuard)
class TradeController {
  constructor(
    private readonly rfqs: RfqsService,
    private readonly orders: OrdersService,
    private readonly messages: MessagesService,
  ) {}

  @Get('rfqs')
  listRfqs(@CurrentUser() user: User) {
    return this.rfqs.list(user);
  }

  @Post('rfqs')
  createRfq(@CurrentUser() user: User, @Payload() body: Body) {
    return this.rfqs.create(user, body);
  }

  @Post('rfqs/:id/quote')
  @HttpCode(200)
  quote(@CurrentUser() user: User, @Param('id') id: string, @Payload() body: Body) {
    return this.rfqs.sendQuote(user, id, body);
  }

  @Post('rfqs/:id/accept')
  accept(@CurrentUser() user: User, @Param('id') id: string, @Payload() body: Body) {
    return this.rfqs.accept(user, id, body);
  }

  @Get('orders')
  listOrders(@CurrentUser() user: User) {
    return this.orders.list(user);
  }

  @Post('orders')
  checkout(@CurrentUser() user: User, @Payload() body: Body) {
    return this.orders.checkout(user, body);
  }

  @Post('orders/:id/actions')
  @HttpCode(200)
  act(@CurrentUser() user: User, @Param('id') id: string, @Payload() body: Body) {
    return this.orders.act(user, id, body);
  }

  @Get('conversations')
  conversations(@CurrentUser() user: User) {
    return this.messages.list(user);
  }

  @Post('conversations')
  send(@CurrentUser() user: User, @Payload() body: Body) {
    return this.messages.send(user, body);
  }
}

@Module({
  imports: [CatalogModule],
  controllers: [TradeController],
  providers: [RfqsService, OrdersService, MessagesService],
  exports: [RfqsService, OrdersService],
})
export class TradeModule {}
