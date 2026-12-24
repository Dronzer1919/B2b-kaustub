# Project rules

Ionic 9, Angular 22 (standalone, zoneless, signals), Capacitor 9. Frontend only.

- Import Ionic components from `@ionic/angular`.
- State that a template reads must be a signal or computed.
- Pages use stores and platform services, never HttpClient or plugins directly.
- `src/app/core/api` is generated. Change `contract/openapi.yaml`, then `npm run api:generate`.
- Never edit a test, budget or gate to make a check pass.
- Work on a branch, never directly on `main`. Ask before adding a dependency or permission.

Commands: `npm run typecheck`, `npm run lint`, `npm run test:ci`, `npm run build`, `npm run e2e`

Done means: all of the above pass, and the report quotes their output.
