import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import {
  InfiniteScrollCustomEvent,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
} from '@ionic/angular';
import { AdminStore, AdminUser, UserInput, UserQuery } from '../../core/data/admin.store';
import { Pager } from '../../core/data/pager';
import { SessionStore } from '../../core/data/session.store';
import { Supplier, TradeStore } from '../../core/data/trade.store';
import { asAppError } from '../../core/http/app-error';
import { Notifier } from '../../shared/ui/notifier.service';

@Component({
  selector: 'app-users-tab',
  imports: [CurrencyPipe, IonInfiniteScroll, IonInfiniteScrollContent],
  styles: `
    h2 {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 800;
    }
    form {
      display: grid;
      gap: var(--app-space-3);
      margin: var(--app-space-3) 0;
    }
    .search {
      max-width: 360px;
      margin: var(--app-space-3) 0;
    }
    .error {
      color: var(--ion-color-danger);
      font-weight: 400;
    }
  `,
  template: `
    <section class="panel">
      <div class="row spread">
        <h2 i18n>Users ({{ list.total() }})</h2>
        @if (!adding()) {
          <button type="button" class="btn small" (click)="openForm()" i18n>Add user</button>
        }
      </div>
      @if (adding()) {
        <form #form (submit)="$event.preventDefault(); submit(form)" novalidate>
          <div class="fields">
            @for (f of fields; track f.name) {
              <label class="field">
                <span>{{ f.label }}</span>
                <input [name]="f.name" [type]="f.type" [autocomplete]="f.auto" />
                @if (errors()[f.name]) {
                  <span class="error">{{ errors()[f.name] }}</span>
                }
              </label>
            }
            <label class="field">
              <span i18n>Role</span>
              <select #role name="role" (change)="chosenRole.set(role.value)">
                <option value="buyer" i18n>Buyer</option>
                <option value="supplier" i18n>Supplier</option>
                <option value="admin" i18n>Administrator</option>
              </select>
            </label>
            @if (chosenRole() === 'supplier') {
              <label class="field">
                <span i18n>Manufacturer</span>
                <select name="supplierId">
                  @for (s of suppliers(); track s.id) {
                    <option [value]="s.id">{{ s.name }}</option>
                  }
                </select>
                @if (errors()['supplierId']) {
                  <span class="error">{{ errors()['supplierId'] }}</span>
                }
              </label>
            }
          </div>
          @if (failure()) {
            <p role="alert">{{ failure() }}</p>
          }
          <div class="row">
            <button type="submit" class="btn" [disabled]="busy()" i18n>Save user</button>
            <button type="button" class="btn ghost" (click)="adding.set(false)" i18n>Cancel</button>
          </div>
        </form>
      }
      <input
        #box
        type="search"
        class="input search"
        placeholder="Name, email or company"
        i18n-placeholder
        aria-label="Search users"
        i18n-aria-label
        (input)="search(box.value)"
      />
      <div class="table-scroll">
        <table class="data">
          <thead>
            <tr>
              <th i18n>User</th>
              <th i18n>Role</th>
              <th i18n>Orders</th>
              <th i18n>Paid</th>
              <th i18n>Status</th>
              <th><span class="sr-only" i18n>Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (u of list.items(); track u.id) {
              <tr>
                <td>
                  {{ u.name }}
                  <div class="muted">{{ u.email }} · {{ u.company }}</div>
                </td>
                <td>{{ roles[u.role] }}</td>
                <td>{{ u.orders }}</td>
                <td>{{ u.paid | currency: 'USD' }}</td>
                <td>
                  <span class="pill" [class.good]="u.status === 'active'">{{
                    u.status === 'active' ? activeLabel : suspendedLabel
                  }}</span>
                </td>
                <td>
                  @if (u.id !== selfId()) {
                    <button type="button" class="btn ghost small" (click)="toggle(u)">
                      {{ u.status === 'active' ? suspendLabel : activateLabel }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (list.failure()) {
        <p role="alert">
          {{ list.failure() }}
          <button type="button" class="btn ghost small" (click)="retry()" i18n>Retry</button>
        </p>
      }
    </section>
    <ion-infinite-scroll [disabled]="!list.hasMore()" (ionInfinite)="more($event)">
      <ion-infinite-scroll-content />
    </ion-infinite-scroll>
  `,
})
export class UsersTab implements OnInit {
  private readonly admin = inject(AdminStore);
  private readonly trade = inject(TradeStore);
  private readonly session = inject(SessionStore);
  private readonly notifier = inject(Notifier);
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly list = new Pager<AdminUser, Pick<UserQuery, 'q'>>(
    (query) => this.admin.users(query),
    20,
  );
  protected readonly selfId = computed(() => this.session.user()?.id);
  protected readonly adding = signal(false);
  protected readonly chosenRole = signal('buyer');
  protected readonly suppliers = signal<Supplier[]>([]);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly failure = signal('');
  protected readonly busy = signal(false);

  protected readonly activeLabel = $localize`Active`;
  protected readonly suspendedLabel = $localize`Suspended`;
  protected readonly suspendLabel = $localize`Suspend`;
  protected readonly activateLabel = $localize`Activate`;
  protected readonly roles: Record<AdminUser['role'], string> = {
    buyer: $localize`Buyer`,
    supplier: $localize`Supplier`,
    admin: $localize`Administrator`,
  };
  protected readonly fields = [
    { name: 'name', label: $localize`Name`, type: 'text', auto: 'off' },
    { name: 'company', label: $localize`Company`, type: 'text', auto: 'off' },
    { name: 'email', label: $localize`Email`, type: 'email', auto: 'off' },
    {
      name: 'password',
      label: $localize`Temporary password`,
      type: 'password',
      auto: 'new-password',
    },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  ngOnInit(): void {
    void this.list.refresh();
  }

  protected search(query: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.list.setFilters({ q: query.trim() || undefined }), 300);
  }

  protected async openForm(): Promise<void> {
    this.errors.set({});
    this.failure.set('');
    this.chosenRole.set('buyer');
    this.adding.set(true);
    try {
      this.suppliers.set((await this.trade.suppliers({ limit: 200 })).items);
    } catch (error) {
      this.failure.set(asAppError(error).message);
    }
  }

  protected async submit(form: HTMLFormElement): Promise<void> {
    if (this.busy()) return;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '');
    this.busy.set(true);
    this.errors.set({});
    this.failure.set('');
    try {
      const user = await this.admin.addUser({
        name: value('name'),
        company: value('company'),
        email: value('email'),
        password: value('password'),
        role: value('role') as UserInput['role'],
        supplierId: value('supplierId') || undefined,
      });
      this.adding.set(false);
      await this.list.refresh();
      await this.notifier.show($localize`${user.name} was added.`);
    } catch (error) {
      const appError = asAppError(error);
      this.errors.set(appError.fields as Record<string, string>);
      this.failure.set(appError.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async toggle(user: AdminUser): Promise<void> {
    try {
      const status = user.status === 'active' ? 'suspended' : 'active';
      this.list.replace(await this.admin.setStatus(user.id, status));
    } catch (error) {
      await this.notifier.show(asAppError(error).message);
    }
  }

  protected retry(): void {
    void (this.list.hasMore() ? this.list.loadMore() : this.list.refresh());
  }

  protected async more(event: InfiniteScrollCustomEvent): Promise<void> {
    await this.list.loadMore();
    await event.target.complete();
  }
}
