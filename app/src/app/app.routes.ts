import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/tabs.page').then((m) => m.TabsPage),
    children: [
      {
        path: 'home',
        title: $localize`Home`,
        loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
      },
      {
        path: 'catalog',
        title: $localize`Catalog`,
        loadComponent: () => import('./features/catalog/catalog.page').then((m) => m.CatalogPage),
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
    path: 'sign-in',
    title: $localize`Sign in`,
    loadComponent: () => import('./features/account/sign-in.page').then((m) => m.SignInPage),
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
