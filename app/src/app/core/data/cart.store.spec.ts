import { TestBed } from '@angular/core/testing';
import { testProviders } from '../../../testing/providers';
import { mockServer } from '../../../testing/mock-server';
import { CartStore, unitPriceFor } from './cart.store';
import { ProductStore } from './product.store';
import { SessionStore } from './session.store';
import { TradeStore } from './trade.store';

const server = mockServer();

describe('Cart and ordering', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterAll(() => server.close());
  beforeEach(() => TestBed.configureTestingModule({ providers: testProviders }));

  const signIn = (role: 'buyer' | 'supplier') =>
    TestBed.inject(SessionStore).signIn({
      email: `${role}@example.com`,
      password: 'password123',
    });

  it('keeps the minimum order and applies quantity tiers', async () => {
    const cart = TestBed.inject(CartStore);
    const product = await TestBed.inject(ProductStore).get('p-5');
    await cart.add(product, 'x.svg', 1);
    expect(cart.lines()[0].quantity).toBe(product.moq);
    await cart.setQuantity(product.id, product.moq * 5);
    expect(unitPriceFor(product, product.moq * 5)).toBeLessThan(product.price);
    expect(cart.total()).toBeCloseTo(product.tiers![1].unitPrice * product.moq * 5);
    await cart.clear();
  });

  it('rejects an order below the minimum or to an unserved destination', async () => {
    await signIn('buyer');
    const trade = TestBed.inject(TradeStore);
    const order = (quantity: number, destination: string) =>
      trade.placeOrder({
        destination,
        shippingMethod: 'sea',
        paymentMethod: 'bank',
        address: { company: 'A', contact: 'B', line1: 'C', city: 'D', postalCode: '1' },
        lines: [{ productId: 'p-5', quantity }],
      });
    await expect(order(1, 'India')).rejects.toMatchObject({ kind: expect.any(String) });
    await expect(order(1000, 'Atlantis')).rejects.toMatchObject({ kind: expect.any(String) });
    expect((await order(1000, 'India'))[0].status).toBe('pending_payment');
  });

  it('turns an accepted quote into an order with the quoted price', async () => {
    await signIn('buyer');
    const trade = TestBed.inject(TradeStore);
    const rfq = await trade.requestQuote({
      productId: 'p-5',
      quantity: 100,
      destination: 'India',
      message: '',
    });
    expect(rfq.status).toBe('quoted');
    const order = await trade.acceptQuote(rfq.id, rfq.quotes[0].id);
    expect(order.lines[0].unitPrice).toBe(rfq.quotes[0].unitPrice);
  });
});
