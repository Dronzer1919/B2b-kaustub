import {
  Body as Payload,
  Controller,
  Get,
  HttpCode,
  Module,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, CurrentUser, User } from '../auth/auth.guard.js';
import { Body } from '../common/input.js';
import { CatalogService } from './catalog.service.js';
import { DocumentsController } from './documents.controller.js';

@Controller('api')
class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('home')
  home() {
    return this.catalog.home();
  }

  @Get('products')
  list(@Query() query: Record<string, string>) {
    return this.catalog.list(query);
  }

  @Get('products/:id')
  detail(@Param('id') id: string) {
    return this.catalog.detail(id);
  }

  @Post('products')
  @UseGuards(AuthGuard)
  create(@CurrentUser() user: User, @Payload() body: Body) {
    return this.catalog.save(user, null, body);
  }

  @Put('products/:id')
  @UseGuards(AuthGuard)
  update(@CurrentUser() user: User, @Param('id') id: string, @Payload() body: Body) {
    return this.catalog.save(user, id, body);
  }

  @Get('suppliers')
  suppliers(@Query() query: Record<string, string>) {
    return this.catalog.suppliers(query);
  }

  @Post('suppliers')
  @UseGuards(AuthGuard)
  createSupplier(@CurrentUser() user: User, @Payload() body: Body) {
    return this.catalog.createSupplier(user, body);
  }

  @Get('suppliers/:id/details')
  @UseGuards(AuthGuard)
  details(@CurrentUser() user: User, @Param('id') id: string) {
    return this.catalog.supplierDetails(user, id);
  }

  @Put('suppliers/:id/details')
  @UseGuards(AuthGuard)
  updateSupplier(@CurrentUser() user: User, @Param('id') id: string, @Payload() body: Body) {
    return this.catalog.updateSupplier(user, id, body);
  }

  @Get('suppliers/:id')
  supplier(@Param('id') id: string) {
    return this.catalog.supplier(id);
  }

  @Post('suppliers/:id/verification')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  verify(@CurrentUser() user: User, @Param('id') id: string, @Payload() body: Body) {
    return this.catalog.verify(user, id, body);
  }
}

@Module({ controllers: [CatalogController, DocumentsController], providers: [CatalogService], exports: [CatalogService] })
export class CatalogModule {}
