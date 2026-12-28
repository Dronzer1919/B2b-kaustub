import { Routes } from '@angular/router';

const home = () => import('./features/home/home.page').then((m) => m.HomePage);

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: 'home', title: $localize`Home`, loadComponent: home },
      {
        path: 'catalog',
        title: $localize`Products`,
        loadComponent: () => import('./features/catalog/catalog.page').then((m) => m.CatalogPage),
      },
      {
        path: 'messages',
        title: $localize`Messages`,
        loadComponent: () =>
          import('./features/messages/messages.page').then((m) => m.MessagesPage),
      },
      {
        path: 'cart',
        title: $localize`Cart`,
        loadComponent: () => import('./features/cart/cart.page').then((m) => m.CartPage),
      },
      {
        path: 'account',
        title: $localize`Account`,
        loadComponent: () => import('./features/account/account.page').then((m) => m.AccountPage),
      },
      { path: '', pathMatch: 'full', redirectTo: 'home' },
    ],
  },
  {
    // Outside the tabs, so these pages cover the tab bar.
    path: 'catalog/:id',
    title: $localize`Product`,
    loadComponent: () => import('./features/catalog/detail.page').then((m) => m.DetailPage),
  },
  {
    path: 'about',
    title: $localize`About us`,
    loadComponent: () => import('./features/about/about.page').then((m) => m.AboutPage),
  },
  {
    path: 'suppliers',
    title: $localize`Manufacturers`,
    loadComponent: () => import('./features/suppliers/suppliers.page').then((m) => m.SuppliersPage),
  },
  {
    path: 'suppliers/:id',
    title: $localize`Supplier`,
    loadComponent: () => import('./features/suppliers/supplier.page').then((m) => m.SupplierPage),
  },
  {
    path: 'rfq/new',
    title: $localize`Request for Quotation`,
    loadComponent: () => import('./features/trade/rfq-new.page').then((m) => m.RfqNewPage),
  },
  {
    path: 'requests',
    title: $localize`Quote requests`,
    loadComponent: () => import('./features/trade/requests.page').then((m) => m.RequestsPage),
  },
  {
    path: 'checkout',
    title: $localize`Checkout`,
    loadComponent: () => import('./features/checkout/checkout.page').then((m) => m.CheckoutPage),
  },
  {
    path: 'orders',
    title: $localize`Orders`,
    loadComponent: () => import('./features/trade/orders.page').then((m) => m.OrdersPage),
  },
  {
    path: 'console',
    title: $localize`Business console`,
    loadComponent: () => import('./features/console/console.page').then((m) => m.ConsolePage),
  },
  {
    path: 'sign-in',
    title: $localize`Sign in`,
    loadComponent: () => import('./features/account/sign-in.page').then((m) => m.SignInPage),
  },
  {
    path: 'register',
    title: $localize`Create account`,
    loadComponent: () => import('./features/account/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'manufacturer/register',
    title: $localize`Register as a manufacturer`,
    loadComponent: () =>
      import('./features/account/manufacturer-register.page').then(
        (m) => m.ManufacturerRegisterPage,
      ),
  },
  {
    path: 'item/new',
    title: $localize`New product`,
    loadComponent: () => import('./features/item-form/item-form.page').then((m) => m.ItemFormPage),
  },
  {
    path: 'item/:id/edit',
    title: $localize`Edit product`,
    loadComponent: () => import('./features/item-form/item-form.page').then((m) => m.ItemFormPage),
  },
  { path: '**', redirectTo: 'home' },
];
