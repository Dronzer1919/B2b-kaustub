import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom, map } from 'rxjs';
import { getHome } from '../api/fn/home/get-home';
import { listConversations } from '../api/fn/messages/list-conversations';
import { sendMessage } from '../api/fn/messages/send-message';
import { actOnOrder } from '../api/fn/orders/act-on-order';
import { createOrder } from '../api/fn/orders/create-order';
import { listOrders } from '../api/fn/orders/list-orders';
import { listProducts } from '../api/fn/products/list-products';
import { acceptQuote } from '../api/fn/rfqs/accept-quote';
import { createRfq } from '../api/fn/rfqs/create-rfq';
import { listRfqs } from '../api/fn/rfqs/list-rfqs';
import { sendQuote } from '../api/fn/rfqs/send-quote';
import { createSupplier } from '../api/fn/suppliers/create-supplier';
import { getSupplierDetails } from '../api/fn/suppliers/get-supplier-details';
import { updateSupplier } from '../api/fn/suppliers/update-supplier';
import { getSupplier } from '../api/fn/suppliers/get-supplier';
import { ListSuppliers$Params, listSuppliers } from '../api/fn/suppliers/list-suppliers';
import { setVerification } from '../api/fn/suppliers/set-verification';
import {
  Address,
  Conversation,
  Home,
  MessageInput,
  Order,
  OrderActionInput,
  OrderInput,
  ProductPage,
  Quote,
  QuoteInput,
  Rfq,
  RfqInput,
  Supplier,
  SupplierInput,
  SupplierResults,
} from '../api/models';
import { StrictHttpResponse } from '../api/strict-http-response';

export type { Address, Conversation, Home, Order, OrderInput, Quote, Rfq, RfqInput, Supplier };
export type { SupplierInput };
export type SupplierQuery = ListSuppliers$Params;
export type OrderAction = OrderActionInput['action'];

/** Home floors, suppliers, quote requests, orders and messages. */
@Injectable({ providedIn: 'root' })
export class TradeStore {
  private readonly http = inject(HttpClient);

  home(): Promise<Home> {
    return body(getHome(this.http, ''));
  }

  suppliers(query: SupplierQuery = {}): Promise<SupplierResults> {
    return body(listSuppliers(this.http, '', query));
  }

  addSupplier(input: SupplierInput): Promise<Supplier> {
    return body(createSupplier(this.http, '', { body: input }));
  }

  supplierDetails(id: string): Promise<SupplierInput> {
    return body(getSupplierDetails(this.http, '', { id }));
  }

  updateSupplier(id: string, input: SupplierInput): Promise<SupplierInput> {
    return body(updateSupplier(this.http, '', { id, body: input }));
  }

  supplier(id: string): Promise<Supplier> {
    return body(getSupplier(this.http, '', { id }));
  }

  setVerification(id: string, verified: boolean): Promise<Supplier> {
    return body(setVerification(this.http, '', { id, body: { verified } }));
  }

  offers(supplierId: string, limit = 12): Promise<ProductPage> {
    return body(listProducts(this.http, '', { supplierId, limit }));
  }

  products(subcategory: string | undefined, limit: number, cursor?: string): Promise<ProductPage> {
    return body(listProducts(this.http, '', { subcategory, limit, cursor }));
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

  acceptQuote(id: string, quoteId: string): Promise<Order> {
    return body(acceptQuote(this.http, '', { id, body: { quoteId } }));
  }

  orders(): Promise<Order[]> {
    return body(listOrders(this.http, ''));
  }

  placeOrder(input: OrderInput): Promise<Order[]> {
    return body(createOrder(this.http, '', { body: input }));
  }

  act(id: string, input: OrderActionInput): Promise<Order> {
    return body(actOnOrder(this.http, '', { id, body: input }));
  }

  conversations(): Promise<Conversation[]> {
    return body(listConversations(this.http, ''));
  }

  send(input: MessageInput): Promise<Conversation> {
    return body(sendMessage(this.http, '', { body: input }));
  }
}

function body<T>(response: Observable<StrictHttpResponse<T>>): Promise<T> {
  return firstValueFrom(response.pipe(map((r) => r.body)));
}
