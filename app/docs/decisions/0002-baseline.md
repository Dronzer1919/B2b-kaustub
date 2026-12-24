# 0002: Performance baseline (not from a production build)

Measured 2026-12-25 on the development configuration with optimisation on, because the production
build fails the budget. Median of 5 runs, mobile preset. Not comparable with the gates.

| Page | Performance | LCP | Blocking time | CLS |
|---|---|---|---|---|
| /catalog | 83 | 3.4 s | 250 ms | 0 |
| /home | 90 | 2.8 s | 140 ms | 0 |

Accessibility, best practices and SEO were 100.
