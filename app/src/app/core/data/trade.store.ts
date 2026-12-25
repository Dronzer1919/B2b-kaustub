import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom, map } from 'rxjs';
import { createOrder } from '../api/fn/orders/create-order';
import { listOrders } from '../api/fn/orders/list-orders';
import { listProducts } from '../api/fn/products/list-products';
import { acceptQuote } from '../api/fn/rfqs/accept-quote';
import { createRfq } from '../api/fn/rfqs/create-rfq';
import { listRfqs } from '../api/fn/rfqs/list-rfqs';
import { sendQuote } from '../api/fn/rfqs/send-quote';
import { getSupplier } from '../api/fn/suppliers/get-supplier';
import { listSuppliers } from '../api/fn/suppliers/list-suppliers';
import { Order, OrderInput, ProductPage, QuoteInput, Rfq, RfqInput, Supplier } from '../api/models';
import { StrictHttpResponse } from '../api/strict-http-response';

export type { Order, Rfq, RfqInput, Supplier };

/** Suppliers, quote requests and orders. */
@Injectable({ providedIn: 'root' })
export class TradeStore {
  private readonly http = inject(HttpClient);

  suppliers(): Promise<Supplier[]> {
    return body(listSuppliers(this.http, ''));
  }

  supplier(id: string): Promise<Supplier> {
    return body(getSupplier(this.http, '', { id }));
  }

  offers(supplierId: string): Promise<ProductPage> {
    return body(listProducts(this.http, '', { supplierId, limit: 12 }));
  }

  featured(): Promise<ProductPage> {
    return body(listProducts(this.http, '', { verified: true, limit: 8 }));
  }

  bestSellers(): Promise<ProductPage> {
    return body(listProducts(this.http, '', { sort: 'popular', limit: 200 }));
  }

  rfqs(): Promise<Rfq[]> {
    return body(listRfqs(this.http, ''));
  }

  requestQuote(input: RfqInput): Promise<Rfq> {
    return body(createRfq(this.http, '', { body: input }));
  }

  sendQuote(id: string, input: QuoteInput): Promise<Rfq> {
    return body(sendQuote(this.http, '', { id, body: input }));
  }

  acceptQuote(id: string): Promise<Order> {
    return body(acceptQuote(this.http, '', { id }));
  }

  orders(): Promise<Order[]> {
    return body(listOrders(this.http, ''));
  }

  placeOrder(input: OrderInput): Promise<Order> {
    return body(createOrder(this.http, '', { body: input }));
  }
}

function body<T>(response: Observable<StrictHttpResponse<T>>): Promise<T> {
  return firstValueFrom(response.pipe(map((r) => r.body)));
}
