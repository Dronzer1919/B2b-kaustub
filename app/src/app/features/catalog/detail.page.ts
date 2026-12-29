import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonRouterLinkWithHref,
  NavController,
  ViewWillEnter,
} from '@ionic/angular';
import { CartStore, unitPriceFor } from '../../core/data/cart.store';
import { Product, ProductStore, ProductSummary } from '../../core/data/product.store';
import { RecentStore } from '../../core/data/recent.store';
import { SessionStore } from '../../core/data/session.store';
import { Supplier, TradeStore } from '../../core/data/trade.store';
import { AppError, asAppError } from '../../core/http/app-error';
import { ShareService } from '../../core/platform/share.service';
import { SiteHeader } from '../../layout/site-header';
import { imageFor, photo } from '../../shared/brand';
import { Notifier } from '../../shared/ui/notifier.service';
import { ProductCard } from '../../shared/ui/product-card';
import { SiteFooter } from '../../shared/ui/site-footer';
import { StateView } from '../../shared/ui/state-view';

@Component({
  selector: 'app-detail',
  imports: [
    CurrencyPipe,
    RouterLink,
    ProductCard,
    SiteFooter,
    SiteHeader,
    StateView,
    IonContent,
    IonHeader,
    IonRouterLinkWithHref,
  ],
  styleUrl: './detail.page.css',
  templateUrl: './detail.page.html',
})
export class DetailPage implements ViewWillEnter {
  readonly id = input.required<string>();

  protected readonly cart = inject(CartStore);
  protected readonly session = inject(SessionStore);
  private readonly products = inject(ProductStore);
  private readonly recent = inject(RecentStore);
  private readonly trade = inject(TradeStore);
  private readonly shareService = inject(ShareService);
  private readonly notifier = inject(Notifier);
  private readonly nav = inject(NavController);

  protected readonly photo = photo;
  protected readonly product = signal<Product | null>(null);
  protected readonly supplier = signal<Supplier | null>(null);
  protected readonly related = signal<ProductSummary[]>([]);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly picture = signal(0);
  protected readonly quantity = signal(1);
  protected readonly quoting = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly mine = computed(() => {
    const user = this.session.user();
    if (user?.role === 'admin') return true;
    return user?.role === 'supplier' && user.supplierId === this.product()?.supplierId;
  });
  protected readonly unitPrice = computed(() => {
    const product = this.product();
    return product ? unitPriceFor(product, this.quantity()) : 0;
  });
  protected readonly subtotal = computed(() => this.unitPrice() * this.quantity());
  protected readonly eligible = computed(
    () => !!this.product()?.shipsTo?.includes(this.cart.destination()),
  );
  /** The quantity range each tier price covers. */
  protected readonly tiers = computed(() => {
    const tiers = this.product()?.tiers ?? [];
    return tiers.map((tier, index) => {
      const next = tiers[index + 1];
      const range = next ? `${tier.minQty} - ${next.minQty - 1}` : `≥ ${tier.minQty}`;
      const active = this.quantity() >= tier.minQty && !(next && this.quantity() >= next.minQty);
      return { ...tier, range, active };
    });
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    const id = this.id();
    this.failure.set(null);
    try {
      const product = await this.products.get(id);
      if (id !== this.id()) return;
      this.product.set(product);
      this.picture.set(0);
      this.quantity.set(product.moq);
      void this.recent.add(product);
      await this.loadExtras(product);
    } catch (error) {
      this.failure.set(asAppError(error));
    }
  }

  /** The supplier box and related products: the page works without them. */
  private async loadExtras(product: Product): Promise<void> {
    try {
      const [supplier, related] = await Promise.all([
        product.supplierId ? this.trade.supplier(product.supplierId) : null,
        this.trade.products(product.subcategory, 24),
      ]);
      this.supplier.set(supplier);
      const kinds = new Map(related.items.map((p) => [p.headline, p]));
      kinds.delete(product.headline);
      this.related.set([...kinds.values()].slice(0, 5));
    } catch {
      this.supplier.set(null);
      this.related.set([]);
    }
  }

  protected setQuantity(value: number): void {
    const moq = this.product()?.moq ?? 1;
    this.quantity.set(Math.max(moq, Math.floor(value) || moq));
  }

  protected async addToCart(product: Product): Promise<void> {
    await this.cart.add(product, imageFor(product), this.quantity());
    await this.notifier.show($localize`Added to cart.`);
  }

  protected async startOrder(product: Product): Promise<void> {
    await this.cart.add(product, imageFor(product), this.quantity());
    await this.nav.navigateForward('/checkout', { queryParams: { only: product.id } });
  }

  protected async orderSample(product: Product): Promise<void> {
    await this.nav.navigateForward('/checkout', { queryParams: { sample: product.id } });
  }

  private signInFirst(product: Product): boolean {
    if (this.session.user()) return false;
    void this.nav.navigateForward('/sign-in', {
      queryParams: { returnUrl: `/catalog/${product.id}` },
    });
    return true;
  }

  protected toggleQuote(product: Product): void {
    if (!this.signInFirst(product)) this.quoting.set(!this.quoting());
  }

  protected async chat(product: Product): Promise<void> {
    if (this.signInFirst(product)) return;
    await this.nav.navigateForward('/messages', {
      queryParams: { supplier: product.supplierId, product: product.id },
    });
  }

  protected async requestQuote(product: Product, date: string, note: string): Promise<void> {
    this.busy.set(true);
    this.problem.set('');
    try {
      await this.trade.requestQuote({
        productId: product.id,
        quantity: this.quantity(),
        destination: this.cart.destination(),
        targetDate: date || null,
        message: note,
      });
      this.quoting.set(false);
      await this.notifier.show($localize`Request sent. Find it under My requests.`);
    } catch (error) {
      this.problem.set(asAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async share(): Promise<void> {
    const product = this.product();
    if (!product) return;
    const outcome = await this.shareService.share(product.name, `/catalog/${product.id}`);
    if (outcome === 'shared') return;
    await this.notifier.show(
      outcome === 'copied' ? $localize`Link copied.` : $localize`The link was not shared.`,
    );
  }
}
