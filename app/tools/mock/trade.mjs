// Quote requests, orders and messages: the rules a real backend would own.
import { round } from './data.mjs';
import { error, ok } from './http.mjs';

const DAY = 86_400_000;
const daysAgo = (days) => new Date(Date.now() - days * DAY).toISOString();
const now = () => new Date().toISOString();
const title = (product) =>
  product.headline ? `${product.headline} (${product.name})` : product.name;

export function createTrade(db) {
  const { settings, users, suppliers, shipping, trade: seed } = db;
  const rfqs = [];
  const orders = [];
  const conversations = [];
  let quoteCount = 0;

  const find = (id) => db.catalogue.find((p) => p.id === id);
  const supplierById = (id) => suppliers.find((s) => s.id === id);
  const hasAccount = (supplierId) => users.some((u) => u.supplierId === supplierId);

  const unitPriceFor = (product, quantity) =>
    product.tiers.reduce(
      (price, tier) => (quantity >= tier.minQty ? tier.unitPrice : price),
      product.price,
    );

  function lineProblem(product, quantity, destination, sample) {
    if (!product) return 'A product in the request no longer exists.';
    if (sample ? quantity !== 1 : !Number.isInteger(quantity) || quantity < product.moq)
      return `${product.name}: the minimum order is ${product.moq} ${product.unit}.`;
    if (!product.shipsTo?.includes(destination))
      return `${product.name} cannot be shipped to ${destination || 'that destination'}.`;
    return null;
  }

  function quoteFrom(supplier, unitPrice, leadTimeDays, terms) {
    return {
      id: `q-${++quoteCount}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      unitPrice: round(unitPrice),
      currency: settings.currency,
      leadTimeDays,
      terms,
      validUntil: new Date(Date.now() + 14 * DAY).toISOString(),
    };
  }

  const event = (order, status, note, at = now()) => {
    order.status = status;
    order.events.push({ status, at, note });
  };

  function createOrder({
    buyer,
    supplierId,
    supplierName,
    destination,
    lines,
    method,
    payment,
    address,
    at,
  }) {
    const rate = shipping.find((s) => s.id === method) ?? shipping[0];
    const goodsTotal = round(lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));
    const shippingFee = round(rate.fee + (goodsTotal * rate.percent) / 100);
    const order = {
      id: `o-${orders.length + 1}`,
      buyerId: buyer.id,
      buyerName: buyer.company || buyer.name,
      supplierId,
      supplierName,
      createdAt: at ?? now(),
      destination,
      currency: settings.currency,
      goodsTotal,
      shippingFee,
      total: round(goodsTotal + shippingFee),
      shippingMethod: rate.id,
      paymentMethod: payment ?? 'bank',
      address,
      status: 'pending_payment',
      reviewed: false,
      paidOut: false,
      lines,
      events: [],
    };
    event(order, 'pending_payment', 'Order placed. Waiting for payment.', order.createdAt);
    orders.unshift(order);
    return order;
  }

  const lineFor = (product, quantity, unitPrice, sample) => ({
    productId: product.id,
    name: title(product),
    quantity,
    unit: product.unit,
    unitPrice,
    image: product.photo ?? product.art,
    sample: !!sample,
  });

  /** Suppliers without a demo account confirm and ship on their own. */
  function autoFulfil(order) {
    if (hasAccount(order.supplierId)) return;
    event(order, 'confirmed', 'Sample supplier confirmed the order.');
    order.tracking = `DEMO-${order.id.toUpperCase()}`;
    event(order, 'shipped', `Shipped. Tracking ${order.tracking}.`);
  }

  function pay(order) {
    event(order, 'paid', 'Simulated payment received and held by the platform.');
    autoFulfil(order);
  }

  const owns = (user, order) =>
    user.role === 'admin' ||
    (user.role === 'buyer' ? order.buyerId === user.id : order.supplierId === user.supplierId);

  const publicOrder = ({ buyerId, ...order }) => order;
  const publicRfq = ({ buyerId, supplierIds, category, ...rfq }) => rfq;
  const publicConversation = ({ buyerId, ...conversation }) => conversation;

  function rfqsFor(user) {
    return rfqs
      .filter(
        (r) =>
          user.role === 'admin' ||
          (user.role === 'buyer' ? r.buyerId === user.id : r.supplierIds.includes(user.supplierId)),
      )
      .map((r) => {
        // A supplier never sees the offers of competitors.
        const quotes =
          user.role === 'supplier'
            ? r.quotes.filter((q) => q.supplierId === user.supplierId)
            : r.quotes;
        return publicRfq({ ...r, quotes });
      });
  }

  function createRfq(buyer, body, at) {
    const quantity = body?.quantity;
    const base = {
      id: `r-${rfqs.length + 1}`,
      buyerId: buyer.id,
      buyerName: buyer.company || buyer.name,
      createdAt: at ?? now(),
      quantity,
      destination: body?.destination,
      targetDate: body?.targetDate || null,
      message: String(body?.message ?? '').slice(0, 500),
      status: 'open',
      quotes: [],
    };
    let rfq;
    if (body?.productId) {
      const product = find(body.productId);
      const problem = lineProblem(product, quantity, body.destination);
      if (problem) return error(422, 'invalid', problem);
      rfq = {
        ...base,
        productId: product.id,
        productName: title(product),
        unit: product.unit,
        supplierIds: [product.supplierId],
      };
      if (!hasAccount(product.supplierId))
        rfq.quotes.push(
          quoteFrom(
            supplierById(product.supplierId),
            unitPriceFor(product, quantity) * 0.98,
            product.leadTimeDays,
            'Sample quote. Ex-works; freight, duties and taxes excluded.',
          ),
        );
    } else {
      const name = String(body?.title ?? '').trim();
      if (name.length < 3) return error(422, 'invalid', 'Say what you want to source.');
      if (!['electronics', 'grocery'].includes(body?.category))
        return error(422, 'invalid', 'Choose a category.');
      if (!Number.isInteger(quantity) || quantity < 1)
        return error(422, 'invalid', 'Enter a quantity of 1 or more.');
      const matching = suppliers.filter(
        (s) =>
          s.status !== 'pending' &&
          s.category === body.category &&
          s.shipsTo.includes(body.destination),
      );
      if (!matching.length)
        return error(422, 'invalid', `No supplier ships to ${body.destination} yet.`);
      rfq = {
        ...base,
        productId: null,
        productName: name.slice(0, 100),
        category: body.category,
        unit: String(body.unit || 'piece').slice(0, 20),
        targetPrice: Number(body.targetPrice) || undefined,
        supplierIds: matching.map((s) => s.id),
      };
      const anchor = rfq.targetPrice ?? 50;
      matching
        .filter((s) => !hasAccount(s.id))
        .slice(0, 3)
        .forEach((supplier, index) =>
          rfq.quotes.push(
            quoteFrom(
              supplier,
              anchor * (1.08 - index * 0.06),
              7 + index * 5,
              'Sample quote. Ex-works; freight, duties and taxes excluded.',
            ),
          ),
        );
    }
    if (rfq.quotes.length) rfq.status = 'quoted';
    rfqs.unshift(rfq);
    return ok(publicRfq(rfq), 201);
  }

  function handleRfqs({ method, pathname, user, body }) {
    if (pathname === '/api/rfqs') {
      if (method === 'GET') return ok(rfqsFor(user));
      if (user.role !== 'buyer') return error(403, 'forbidden', 'Only buyer accounts can do this.');
      return createRfq(user, body);
    }
    const [, rfqId, action] = /^\/api\/rfqs\/([^/]+)\/(quote|accept)$/.exec(pathname) ?? [];
    const rfq = rfqs.find((r) => r.id === rfqId);
    if (method !== 'POST' || !rfq) return error(404, 'not_found', 'Request not found.');
    if (rfq.status === 'accepted') return error(422, 'invalid', 'This request is already ordered.');

    if (action === 'quote') {
      if (!rfq.supplierIds.includes(user.supplierId))
        return error(403, 'forbidden', 'This request was not sent to you.');
      const terms = String(body?.terms ?? '').trim();
      if (!(body?.unitPrice >= 0.01) || !Number.isInteger(body?.leadTimeDays) || !terms)
        return error(422, 'invalid', 'Enter a price, lead time and terms.');
      const quote = quoteFrom(
        supplierById(user.supplierId),
        body.unitPrice,
        body.leadTimeDays,
        terms.slice(0, 300),
      );
      rfq.quotes = [...rfq.quotes.filter((q) => q.supplierId !== user.supplierId), quote];
      rfq.status = 'quoted';
      return ok(publicRfq({ ...rfq, quotes: [quote] }));
    }

    if (rfq.buyerId !== user.id) return error(403, 'forbidden', 'This is not your request.');
    const quote = rfq.quotes.find((q) => q.id === body?.quoteId);
    if (!quote) return error(422, 'invalid', 'There is no quote to accept.');
    const product = rfq.productId ? find(rfq.productId) : null;
    rfq.status = 'accepted';
    const line = product
      ? lineFor(product, rfq.quantity, quote.unitPrice)
      : {
          productId: null,
          name: rfq.productName,
          quantity: rfq.quantity,
          unit: rfq.unit,
          unitPrice: quote.unitPrice,
          image: 'containers',
          sample: false,
        };
    const order = createOrder({
      buyer: user,
      supplierId: quote.supplierId,
      supplierName: quote.supplierName,
      destination: rfq.destination,
      lines: [line],
      method: 'sea',
    });
    return ok(publicOrder(order), 201);
  }

  function act(user, order, body) {
    const is = (role, ...statuses) => user.role === role && statuses.includes(order.status);
    switch (body?.action) {
      case 'pay':
        if (!is('buyer', 'pending_payment')) break;
        pay(order);
        return ok(publicOrder(order));
      case 'cancel':
        if (!is('buyer', 'pending_payment')) break;
        event(order, 'cancelled', 'Cancelled by the buyer before payment.');
        return ok(publicOrder(order));
      case 'confirm':
        if (!is('supplier', 'paid')) break;
        event(order, 'confirmed', 'Supplier confirmed the order and started preparing it.');
        return ok(publicOrder(order));
      case 'ship': {
        if (!is('supplier', 'confirmed')) break;
        const tracking = String(body.tracking ?? '').trim();
        if (!tracking) return error(422, 'invalid', 'Enter a tracking number.');
        order.tracking = tracking.slice(0, 60);
        event(order, 'shipped', `Shipped. Tracking ${order.tracking}.`);
        return ok(publicOrder(order));
      }
      case 'receive':
        if (!is('buyer', 'shipped')) break;
        event(order, 'completed', 'Buyer confirmed receipt. Supplier payout is due.');
        return ok(publicOrder(order));
      case 'review': {
        if (!is('buyer', 'completed') || order.reviewed) break;
        const comment = String(body.comment ?? '').trim();
        if (!(body.rating >= 1 && body.rating <= 5) || !comment)
          return error(422, 'invalid', 'Choose a rating and write a comment.');
        order.reviewed = true;
        for (const line of order.lines)
          if (line.productId)
            (db.productReviews[line.productId] ??= []).unshift({
              author: `${order.buyerName}, ${order.destination}`,
              rating: Math.round(body.rating),
              comment: comment.slice(0, 300),
            });
        return ok(publicOrder(order));
      }
      case 'payout':
        if (!is('admin', 'completed') || order.paidOut) break;
        order.paidOut = true;
        order.events.push({
          status: 'completed',
          at: now(),
          note: 'Payout released to the supplier.',
        });
        return ok(publicOrder(order));
    }
    return error(422, 'invalid', 'That step is not possible for this order.');
  }

  function handleOrders({ method, pathname, user, body }) {
    if (pathname === '/api/orders') {
      if (method === 'GET') return ok(orders.filter((o) => owns(user, o)).map(publicOrder));
      if (user.role !== 'buyer') return error(403, 'forbidden', 'Only buyer accounts can do this.');
      if (!body?.lines?.length) return error(422, 'invalid', 'The cart is empty.');
      const address = body.address ?? {};
      if (
        ['company', 'contact', 'line1', 'city', 'postalCode'].some(
          (k) => !String(address[k] ?? '').trim(),
        )
      )
        return error(422, 'invalid', 'Complete the delivery address.');
      // Price, MOQ and destination are checked again here, never trusted from the client.
      const lines = body.lines.map(({ productId, quantity, sample }) => {
        const product = find(productId);
        return {
          product,
          quantity,
          sample,
          problem: lineProblem(product, quantity, body.destination, sample),
        };
      });
      const problem = lines.find((line) => line.problem)?.problem;
      if (problem) return error(422, 'invalid', problem);
      const bySupplier = Map.groupBy(lines, (l) => l.product.supplierId);
      const created = [...bySupplier].map(([supplierId, group]) =>
        createOrder({
          buyer: user,
          supplierId,
          supplierName: group[0].product.supplierName,
          destination: body.destination,
          method: body.shippingMethod,
          payment: body.paymentMethod,
          address,
          lines: group.map((l) =>
            lineFor(
              l.product,
              l.quantity,
              l.sample ? l.product.samplePrice : unitPriceFor(l.product, l.quantity),
              l.sample,
            ),
          ),
        }),
      );
      return ok(created.map(publicOrder), 201);
    }
    const id = /^\/api\/orders\/([^/]+)\/actions$/.exec(pathname)?.[1];
    const order = orders.find((o) => o.id === id && owns(user, o));
    if (method !== 'POST' || !order) return error(404, 'not_found', 'Order not found.');
    return act(user, order, body);
  }

  function handleConversations({ method, user, body }) {
    // Administrators share the support threads and never see what buyers write.
    const mine = (c) =>
      user.role === 'admin'
        ? !!c.support
        : user.role === 'buyer'
          ? c.buyerId === user.id
          : c.supplierId === user.supplierId;
    if (method === 'GET') return ok(conversations.filter(mine).map(publicConversation));

    const text = String(body?.text ?? '')
      .trim()
      .slice(0, 500);
    if (!text) return error(422, 'invalid', 'Write a message.');
    let conversation = conversations.find((c) =>
      body.conversationId
        ? c.id === body.conversationId && mine(c)
        : mine(c) && c.supplierId === body.supplierId,
    );
    if (!conversation) {
      const supplier = supplierById(body.supplierId);
      if (!supplier || user.role === 'supplier')
        return error(404, 'not_found', 'Conversation not found.');
      conversation = {
        id: `c-${conversations.length + 1}`,
        buyerId: user.id,
        buyerName: user.role === 'admin' ? 'Platform admin' : user.company || user.name,
        ...(user.role === 'admin' ? { support: true } : {}),
        supplierId: supplier.id,
        supplierName: supplier.name,
        messages: [],
      };
      conversations.unshift(conversation);
    }
    const product = body.productId ? find(body.productId) : null;
    if (product)
      Object.assign(conversation, { productId: product.id, productName: title(product) });
    const from = user.role;
    conversation.messages.push({ from, text, at: now() });
    if (from === 'buyer' && !hasAccount(conversation.supplierId))
      conversation.messages.push({
        from: 'supplier',
        text: 'Automatic reply from this sample supplier: thank you, we will come back with details. You can also request a quote from the product page.',
        at: now(),
      });
    return ok(publicConversation(conversation), 201);
  }

  seedSamples();

  /** The demo buyer starts with some requests, orders and a conversation. */
  function seedSamples() {
    const buyer = users.find((u) => u.role === 'buyer');
    const { sourcing } = seed;
    createRfq(buyer, sourcing, daysAgo(sourcing.daysAgo));
    for (const request of [...seed.requests].reverse()) {
      const product = find(request.productId);
      createRfq(buyer, request, daysAgo(request.daysAgo));
      if (request.quote) {
        rfqs[0].quotes = [
          quoteFrom(
            supplierById(product.supplierId),
            unitPriceFor(product, request.quantity) * (1 - request.quote.discount),
            product.leadTimeDays,
            request.quote.terms,
          ),
        ];
        rfqs[0].status = 'quoted';
      }
    }
    for (const sample of [...seed.orders].reverse()) {
      const product = find(sample.lines[0].productId);
      const at = daysAgo(sample.daysAgo);
      const order = createOrder({
        buyer,
        supplierId: product.supplierId,
        supplierName: product.supplierName,
        destination: sample.destination,
        method: 'air',
        at,
        lines: sample.lines.map(({ quantity }) =>
          lineFor(product, quantity, unitPriceFor(product, quantity)),
        ),
      });
      if (sample.status !== 'pending_payment') pay(order);
      if (sample.status === 'completed') event(order, 'completed', 'Buyer confirmed receipt.');
    }
    for (const sample of seed.conversations) {
      const supplier = supplierById(sample.supplierId);
      const product = find(sample.productId);
      conversations.push({
        id: `c-${conversations.length + 1}`,
        buyerId: buyer.id,
        buyerName: buyer.company,
        supplierId: supplier.id,
        supplierName: supplier.name,
        productId: product.id,
        productName: title(product),
        messages: sample.messages.map((m) => ({ ...m, at: daysAgo(sample.daysAgo) })),
      });
    }
  }

  const ordersOf = (buyerId) => orders.filter((o) => o.buyerId === buyerId);

  return { handleRfqs, handleOrders, handleConversations, ordersOf };
}
