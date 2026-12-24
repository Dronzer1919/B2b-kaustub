# B2B marketplace app

Ionic 9, Angular 22 and Capacitor 9. Frontend only; the API is mocked from `contract/openapi.yaml`.

**Status:** the production build currently fails the initial bundle budget.
See `docs/decisions/0001-bundle-budget.md`.

## Run it

Needs Node 24.15 or later.

```sh
npm ci
npm run mock    # API on http://localhost:4300 (also serves the last build)
npm start       # app on http://localhost:4200, /api is proxied to the mock
```

Demo accounts: `supplier@example.com` and `buyer@example.com`, password `password123`.

## Checks

`npm run typecheck`, `npm run lint`, `npm run test:ci`, `npm run build`, `npm run e2e`

`npm run e2e` tests whatever is in `dist/`. While the production build fails, build with
`npx ng build --configuration development --optimization --source-map=false` first.

## Android

```sh
npx ng build && npx cap sync android && npx cap run android
```

The app calls `/api` on its own origin, so an installed APK has no backend. For a smoke test, serve
it from the mock: `npx cap run android --url http://<computer-ip>:4300`.

## Not built yet

RFQ and quotes, supplier search, cart, orders, admin screens, payments, translations.
