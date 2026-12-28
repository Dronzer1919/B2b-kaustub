import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonRouterLinkWithHref,
  ViewDidEnter,
  ViewWillLeave,
} from '@ionic/angular';
import { NO_FILTERS, ProductStore } from '../../core/data/product.store';
import { SiteHeader } from '../../layout/site-header';
import { BRAND, DESTINATIONS } from '../../shared/brand';
import { SiteFooter } from '../../shared/ui/site-footer';
import { Renderer, Vec } from './gl';
import { STAGE_SECONDS, focusAt, paintGround, paintScene, stageAt } from './warehouse.scene';

@Component({
  selector: 'app-about',
  imports: [RouterLink, IonContent, IonHeader, IonRouterLinkWithHref, SiteHeader, SiteFooter],
  styleUrl: './about.page.css',
  templateUrl: './about.page.html',
})
export class AboutPage implements ViewDidEnter, ViewWillLeave {
  protected readonly brand = BRAND;
  protected readonly steps = [
    {
      title: $localize`Request and quote`,
      text: $localize`A buyer picks products or posts one sourcing request. Suppliers answer with quotes that can be compared side by side.`,
    },
    {
      title: $localize`Order and pay`,
      text: $localize`Each supplier gets its own order. The goods are gathered at the loading bay. Payment on this site is simulated.`,
    },
    {
      title: $localize`Confirm and load`,
      text: $localize`The supplier confirms the order, and the forklift moves the pallets onto the truck.`,
    },
    {
      title: $localize`Ship`,
      text: $localize`The order is marked as shipped and the truck leaves the dock for the delivery address.`,
    },
    {
      title: $localize`Receive and review`,
      text: $localize`The buyer confirms receipt, which completes the order, and can then review it.`,
    },
  ];

  protected readonly destinations = DESTINATIONS;
  protected readonly values = [
    {
      title: $localize`Tiered factory pricing`,
      text: $localize`The unit price drops as the order quantity rises.`,
    },
    {
      title: $localize`Samples before bulk`,
      text: $localize`Try one unit before committing to the minimum order.`,
    },
    {
      title: $localize`Quotes from several suppliers`,
      text: $localize`One sourcing request reaches the suppliers that match it.`,
    },
    {
      title: $localize`Talk to the supplier`,
      text: $localize`Send a message from a product or supplier page.`,
    },
  ];
  /** Subcategory names are also the catalogue's filter values, so they are not translated. */
  protected readonly categories = [
    {
      name: $localize`Electronics`,
      items: [
        'Computers',
        'Point of sale',
        'Accessories',
        'Networking & security',
        'Power & storage',
      ],
    },
    {
      name: $localize`Grocery`,
      items: ['Rice & grains', 'Beverages', 'Oils & spices', 'Pantry', 'Snacks & sweeteners'],
    },
  ];
  protected readonly shipping = [
    {
      name: $localize`Sea freight`,
      time: $localize`About 28 days`,
      cost: $localize`$120 + 2% of goods`,
    },
    {
      name: $localize`Air freight`,
      time: $localize`About 9 days`,
      cost: $localize`$180 + 6% of goods`,
    },
    {
      name: $localize`Express courier`,
      time: $localize`About 4 days`,
      cost: $localize`$60 + 12% of goods`,
    },
  ];
  protected readonly joining = [
    {
      title: $localize`Register`,
      text: $localize`Enter your company details, category and the countries you ship to.`,
    },
    {
      title: $localize`Add documents`,
      text: $localize`Upload 1 to 5 company documents, up to 5 MB together.`,
    },
    {
      title: $localize`Pay the fee`,
      text: $localize`A one-time registration fee of $99, simulated in this demonstration.`,
    },
    {
      title: $localize`Get verified`,
      text: $localize`The marketplace team reviews your application. Once approved, you are listed as verified.`,
    },
  ];
  protected readonly questions = [
    {
      q: $localize`Do I need an account?`,
      a: $localize`You can browse without one. Sign in to order, request quotes, track orders and send messages.`,
    },
    {
      q: $localize`Can one cart hold products from different suppliers?`,
      a: $localize`Yes. Checkout creates a separate order for each supplier, each with its own timeline.`,
    },
    {
      q: $localize`When is the supplier paid?`,
      a: $localize`After you confirm receipt, the marketplace team releases the payout.`,
    },
    {
      q: $localize`Are the companies and prices real?`,
      a: $localize`No. Companies, prices, ratings and orders are sample data.`,
    },
  ];

  protected readonly stage = signal(0);
  protected readonly playing = signal(true);
  protected readonly follow = signal(true);
  protected readonly unsupported = signal(false);

  private readonly products = inject(ProductStore);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly label = viewChild.required<ElementRef<HTMLElement>>('label');
  private renderer: Renderer | null = null;
  private frameId = 0;
  private last = 0;
  private time = 0;
  private yaw = Math.PI / 4;
  private zoom = 1;
  private dragX: number | null = null;
  private view = { target: [6, 0, 16] as Vec, zoom: 23 };

  constructor() {
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.playing.set(false);
      this.time = STAGE_SECONDS * 0.5;
    }
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  ionViewDidEnter(): void {
    this.renderer ??= Renderer.create(this.canvas().nativeElement);
    if (!this.renderer) {
      this.unsupported.set(true);
      return;
    }
    this.stop();
    this.last = 0;
    this.frameId = requestAnimationFrame((now) => this.tick(now));
  }

  ionViewWillLeave(): void {
    this.stop();
  }

  protected browse(subcategory: string | null): void {
    this.products.setFilters({ ...NO_FILTERS, subcategory });
  }

  protected toggle(): void {
    this.playing.update((on) => !on);
  }

  protected show(index: number): void {
    // While paused, land in the middle of the action.
    this.time = STAGE_SECONDS * (index + (this.playing() ? 0 : 0.5));
    this.stage.set(index);
    this.follow.set(true);
  }

  protected overview(): void {
    this.follow.update((on) => !on);
  }

  protected rotate(step: number): void {
    this.yaw += step;
  }

  protected magnify(factor: number): void {
    this.zoom = Math.min(1.8, Math.max(0.55, this.zoom * factor));
  }

  protected drag(event: PointerEvent): void {
    if (event.type === 'pointerdown') {
      this.dragX = event.clientX;
      (event.target as Element).setPointerCapture(event.pointerId);
    } else if (event.type !== 'pointermove') {
      this.dragX = null;
    } else if (this.dragX !== null) {
      this.yaw -= (event.clientX - this.dragX) * 0.008;
      this.dragX = event.clientX;
    }
  }

  private stop(): void {
    cancelAnimationFrame(this.frameId);
  }

  private tick(now: number): void {
    const seconds = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    if (this.playing()) this.time += seconds;
    this.draw(seconds);
    this.frameId = requestAnimationFrame((next) => this.tick(next));
  }

  private draw(seconds: number): void {
    const renderer = this.renderer!;
    const { stage } = stageAt(this.time);
    if (stage !== this.stage()) this.stage.set(stage);

    const focus = focusAt(this.time);
    const goal = this.follow() ? focus : { target: [6, 0, 16] as Vec, zoom: 23 };
    // Glide towards the goal; jump there when nothing should move.
    const n = this.playing() ? 1 - Math.exp(-seconds * 2.5) : 1;
    this.view = {
      target: this.view.target.map((v, i) => v + (goal.target[i]! - v) * n) as Vec,
      zoom: this.view.zoom + (goal.zoom - this.view.zoom) * n,
    };

    const dark = document.documentElement.classList.contains('ion-palette-dark');
    renderer.render(
      { target: this.view.target, yaw: this.yaw, zoom: this.view.zoom * this.zoom },
      () =>
        paintGround(
          renderer,
          dark ? [0.19, 0.17, 0.16] : [0.93, 0.92, 0.9],
          dark ? [0.11, 0.1, 0.1] : [0.74, 0.73, 0.72],
        ),
      () => paintScene(renderer, this.time),
      dark ? [0.1, 0.09, 0.08] : [0.7, 0.68, 0.66],
    );

    const { left, top } = renderer.project(focus.label);
    const style = this.label().nativeElement.style;
    style.left = `${Math.min(85, Math.max(15, left))}%`;
    style.top = `${Math.min(90, Math.max(12, top))}%`;
  }
}
