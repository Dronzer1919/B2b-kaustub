# B2B marketplace API

NestJS 12 on Fastify, with PostgreSQL. It implements `../app/contract/openapi.yaml`, so the Angular
app works with it or with the mock without changes.

## Run it

```sh
npm ci
npm run seed    # once: fills the database with the sample data
npm run dev     # http://localhost:4300
```

Then run `npm start` in `../app`. It uses whatever already listens on port 4300, so start the API
first.

Without `DATABASE_URL` the API uses PostgreSQL embedded in the process (PGlite), stored in `.data/`.
That is for development only: one process at a time. Delete `.data/` to start again.

For a real server, see `.env.example` and `docker-compose.yml`.

## Tests

`npm test` checks the access and order rules. To run the browser tests of the app against this API,
seed with `DEMO_PRICES=false` and serve the built app with `STATIC_DIR`.

## Layout

- `src/auth/`: sign-in, registration, token guard.
- `src/catalog/`: home, products, suppliers.
- `src/trade/`: quotes, orders, messages.
- `src/db/`: connection, `schema.sql`, seed.
- `data/`: the sample data the seed loads. The frontend's test mock reads it too.
- `src/common/`: errors, input reading, cache.

## Before production

- **Payments** are simulated. With `NODE_ENV=production` the pay step is refused until a payment
  provider is connected in `src/trade/orders.service.ts`.
- **Schema changes** need a migration tool. `schema.sql` only creates what is missing.
- **Photos** are stored in the database as data URLs. Move them to object storage.
- **Rate limits** are counted per instance.
- Accounts for suppliers and administrators, password reset and email verification are not built.

## Moving to another stack later

The frontend depends only on the OpenAPI contract, and the data model is plain SQL in
`src/db/schema.sql`. A rewrite in another language keeps both.
