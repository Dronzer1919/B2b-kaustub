# B2B marketplace app

Ionic 9, Angular 22 and Capacitor 9. Frontend only; the backend is in `../api`, and both follow
`contract/openapi.yaml`. A mock of the same contract serves the tests.

**Status:** the production build currently fails the initial bundle budget.
See `docs/decisions/0001-bundle-budget.md`.

## Run it

Needs Node 24.15 or later.

```sh
npm ci
npm ci --prefix ../api
npm start       # backend on port 4300 and the app on http://localhost:4200
```

Demo accounts, password `password123`: `buyer@example.com`, `supplier@example.com` (owns supplier
`s-1`, Example Electronics Co), `manufacturer@example.com` (no company yet, for trying the
registration) and `admin@example.com`. New buyers and manufacturers can register.

The sample data is in `../api/data`. After editing it, delete `../api/.data` and run
`npm run seed` in `../api`.

## Checks

`npm run typecheck`, `npm run lint`, `npm run test:ci`, `npm run build`, `npm run e2e`

`npm run e2e` needs the test data, so stop `npm start` and `npm run mock` first: it would reuse that server.

`npm run e2e` tests whatever is in `dist/`. While the production build fails, build with
`npx ng build --configuration development --optimization --source-map=false` first.

## Android

```sh
npx ng build && npx cap sync android && npx cap run android
```

The app calls `/api` on its own origin, so an installed APK has no backend. For a smoke test, serve
it from the mock: `npx cap run android --url http://<computer-ip>:4300`.

## Trade flow

1. Buyer finds a product, then orders (cart or Start order), orders a sample, chats, or requests a
   quote. `/rfq/new` sends one sourcing request to every matching supplier.
2. Checkout creates one order per supplier: `pending_payment`.
3. Buyer pays (simulated): `paid`.
4. Supplier confirms (`confirmed`), then ships with a tracking number (`shipped`).
5. Buyer confirms receipt (`completed`) and leaves a review.
6. Admin releases the supplier payout.

Only `s-1` has a sign-in. Orders from other suppliers go to `shipped` as soon as they are paid, and
those suppliers quote and reply automatically.

## Layout

- `contract/openapi.yaml`: the API. `npm run api:generate` rebuilds `src/app/core/api`.
- `../api/data/*.json`: the sample data, used by the backend seed and the test mock.
- `tools/mock/`: `api.mjs` (routes), `trade.mjs` (quotes, orders, messages), `data.mjs` (loads `../api/data`).
- `src/app/features/`: one folder per screen area. `src/app/layout/`: header and mobile tabs.
- `public/img/`: product photos. Sources and licences are in `public/img/credits.html`.

The home page follows the section order common to large B2B marketplaces. The data is original
sample data: no other marketplace's listings, photos or API responses are copied.

With the backend, changes are kept in its database. With the mock, they end when it restarts.

## Not built yet

Real payments, shipping carriers and authentication; a real backend and database; disputes and
refunds; translations.
