# Storefront load test

For a reusable script and result interpretation checklist that can be adapted to other authorized sites,
see `LOAD_TESTING_GUIDE.md` and `generic-website.k6.js`.

This read-only k6 test measures the public product and offer APIs without creating carts or orders.
Run it against a staging environment with production-like MySQL, Redis, PHP workers, and data volume.

## Quick run

```powershell
k6 run -e BASE_URL=https://staging.example.com tests/Performance/storefront-browse.k6.js
```

## 1,000 concurrent visitors

```powershell
k6 run `
  -e BASE_URL=https://staging.example.com `
  -e VUS=1000 `
  -e RAMP_UP=2m `
  -e HOLD=5m `
  -e RAMP_DOWN=1m `
  -e PRODUCT_SLUG=example-product `
  tests/Performance/storefront-browse.k6.js
```

The test fails when more than 1% of requests fail, p95 exceeds 750 ms, or p99 exceeds 1.5 seconds.
Increase traffic gradually (100, 250, 500, then 1,000 users) and watch application logs, MySQL slow
queries, database connections, PHP workers, CPU, and memory.

The product APIs include resolved offer pricing, so the default run measures the main storefront offer
calculation path. Public offer-list/detail APIs are limited to 120 requests per minute per IP. To include
them in a low-rate or distributed test, pass `-e INCLUDE_OFFERS=1 -e OFFER_SLUG=example-offer`.

Do not run this against production without approval. Checkout/order load testing is intentionally kept
separate because it creates real orders and is protected by checkout rate limits.
