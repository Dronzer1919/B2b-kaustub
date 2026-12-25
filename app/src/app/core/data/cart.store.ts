import { Injectable, computed, inject, signal } from '@angular/core';
import { SettingsStorage } from '../platform/settings-storage.service';
import { Product } from './product.store';

export interface CartLine {
  productId: string;
  name: string;
  image: string;
  supplierName: string;
  unit: string;
  currency: string;
  price: number;
  moq: number;
  tiers: { minQty: number; unitPrice: number }[];
  shipsTo: string[];
  quantity: number;
}

interface Saved {
  lines: CartLine[];
  destination: string;
}

/** The unit price of the highest quantity tier that is reached. */
export function unitPriceFor(
  offer: { price: number; tiers?: CartLine['tiers'] },
  quantity: number,
): number {
  return (offer.tiers ?? []).reduce(
    (price, tier) => (quantity >= tier.minQty ? tier.unitPrice : price),
    offer.price,
  );
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly storage = inject(SettingsStorage);
  private loaded?: Promise<void>;

  readonly lines = signal<CartLine[]>([]);
  readonly destination = signal('India');
  readonly count = computed(() => this.lines().length);
  readonly total = computed(() =>
    this.lines().reduce((sum, l) => sum + unitPriceFor(l, l.quantity) * l.quantity, 0),
  );
  /** One shipment per seller. */
  readonly groups = computed(() => {
    const groups = new Map<string, CartLine[]>();
    for (const line of this.lines()) {
      groups.set(line.supplierName, [...(groups.get(line.supplierName) ?? []), line]);
    }
    return [...groups].map(([supplier, lines]) => ({ supplier, lines }));
  });
  readonly blocked = computed(() =>
    this.lines().filter((l) => !l.shipsTo.includes(this.destination())),
  );

  load(): Promise<void> {
    this.loaded ??= this.storage.get<Saved>('cart').then((saved) => {
      if (!saved) return;
      this.lines.set(saved.lines);
      this.destination.set(saved.destination);
    });
    return this.loaded;
  }

  async add(product: Product, image: string, quantity: number): Promise<void> {
    await this.load();
    const line: CartLine = {
      productId: product.id,
      name: product.headline ?? product.name,
      image,
      supplierName: product.supplierName,
      unit: product.unit,
      currency: product.currency,
      price: product.price,
      moq: product.moq,
      tiers: product.tiers ?? [],
      shipsTo: product.shipsTo ?? [],
      quantity: Math.max(product.moq, quantity),
    };
    const exists = this.lines().some((l) => l.productId === product.id);
    this.lines.update((lines) =>
      exists ? lines.map((l) => (l.productId === product.id ? line : l)) : [...lines, line],
    );
    await this.save();
  }

  /** Quantity never goes below the minimum order. */
  async setQuantity(productId: string, quantity: number): Promise<void> {
    this.lines.update((lines) =>
      lines.map((l) =>
        l.productId === productId
          ? { ...l, quantity: Math.max(l.moq, Math.floor(quantity) || l.moq) }
          : l,
      ),
    );
    await this.save();
  }

  async remove(productId: string): Promise<void> {
    this.lines.update((lines) => lines.filter((l) => l.productId !== productId));
    await this.save();
  }

  async setDestination(destination: string): Promise<void> {
    await this.load();
    this.destination.set(destination);
    await this.save();
  }

  async clear(): Promise<void> {
    this.lines.set([]);
    await this.save();
  }

  private save(): Promise<void> {
    return this.storage.set('cart', { lines: this.lines(), destination: this.destination() });
  }
}
