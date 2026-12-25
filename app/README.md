# B2B marketplace app

Ionic 9, Angular 22 and Capacitor 9. Frontend only; the API is mocked from `contract/openapi.yaml`.

**Status:** the production build currently fails the initial bundle budget.
See `docs/decisions/0001-bundle-budget.md`.

## Run it

Needs Node 24.15 or later.

```sh
npm ci
npm run mock    # demo data, API on http://localhost:4300 (also serves the last build)
npm start       # app on http://localhost:4200, /api is proxied to the mock
```

Demo accounts: `supplier@example.com` and `buyer@example.com`, password `password123`.

## Checks

`npm run typecheck`, `npm run lint`, `npm run test:ci`, `npm run build`, `npm run e2e`

`npm run e2e` needs the test data, so stop `npm run mock` first: it would reuse that server.

`npm run e2e` tests whatever is in `dist/`. While the production build fails, build with
`npx ng build --configuration development --optimization --source-map=false` first.

## Android

```sh
npx ng build && npx cap sync android && npx cap run android
```

The app calls `/api` on its own origin, so an installed APK has no backend. For a smoke test, serve
it from the mock: `npx cap run android --url http://<computer-ip>:4300`.

## What is in the app

- Home, catalog with filters and sorting, product detail with quantity tiers and destination checks.
- Supplier search and supplier profiles.
- Cart grouped by seller, order placement and order history.
- Quote requests: a buyer asks, the supplier account quotes its own products (`p-1` to `p-3`), and
  the buyer accepts. Other suppliers answer at once with a sample quote.
- Light and dark themes. `TradeHarbor` is a placeholder name (`src/app/shared/brand.ts`).

All data is sample data held in memory by the mock, so requests and orders end when it restarts.

## Not built yet

Admin screens, payments, supplier order fulfilment, translations.
