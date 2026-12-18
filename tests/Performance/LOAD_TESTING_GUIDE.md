# Reusable website load-testing guide

Use this guide to test websites you own or have explicit permission to test. The generic script sends
read-only `GET` requests and does not submit forms, create orders, or modify data.

## 1. Verify k6

Open a new PowerShell window:

```powershell
k6 version
```

If the command is not available in an older terminal session, reopen PowerShell or use:

```powershell
& "C:\Program Files\k6\k6.exe" version
```

## 2. Run a safe baseline

Replace the URL and comma-separated paths with the site you are authorized to test:

```powershell
k6 run `
  -e BASE_URL=https://staging.example.com `
  -e "PATHS=/,/products,/about" `
  -e VUS=1 `
  -e RAMP_UP=5s `
  -e HOLD=20s `
  -e RAMP_DOWN=5s `
  tests\Performance\generic-website.k6.js
```

The baseline confirms that URLs return successful responses before adding load.

## 3. Increase traffic gradually

Test one level at a time: `10`, `25`, `50`, `100`, `250`, `500`, then `1000` virtual users. Do not
jump directly to a high number.

```powershell
k6 run `
  -e BASE_URL=https://staging.example.com `
  -e "PATHS=/,/products,/products/example-product" `
  -e VUS=50 `
  -e RAMP_UP=1m `
  -e HOLD=5m `
  -e RAMP_DOWN=30s `
  tests\Performance\generic-website.k6.js
```

`VUS` is the maximum number of simulated concurrent users. `RAMP_UP` reaches that number gradually,
`HOLD` keeps the load steady, and `RAMP_DOWN` removes it gradually. `THINK_TIME` defaults to one second
between user iterations and can be changed with `-e THINK_TIME=2`.

## 4. Read the result

Use these metrics instead of judging only by the average:

| k6 metric                 | Meaning                                 | Default pass target               |
| ------------------------- | --------------------------------------- | --------------------------------- |
| `http_req_failed`         | Failed HTTP requests                    | Less than 1%                      |
| `http_req_duration p(95)` | 95% of requests finish within this time | Below 750 ms                      |
| `http_req_duration p(99)` | 99% of requests finish within this time | Below 1,500 ms                    |
| `http_reqs`               | Total and per-second request throughput | Must remain stable as VUs rise    |
| `iterations`              | Completed simulated user loops          | Must continue increasing steadily |

The script exits with a failed threshold when any default target is crossed. Targets can be adjusted for
a known business requirement:

```powershell
k6 run `
  -e BASE_URL=https://staging.example.com `
  -e "PATHS=/,/products" `
  -e VUS=100 `
  -e P95_MS=1000 `
  -e P99_MS=2000 `
  -e MAX_FAILURE_RATE=0.01 `
  tests\Performance\generic-website.k6.js
```

## 5. Decide tested capacity

The tested capacity is the highest sustained VU level that passes all agreed thresholds for at least
five minutes while server health remains safe. For example:

| VUs |    p95 |    p99 | Failures | Decision |
| --: | -----: | -----: | -------: | -------- |
|  50 | 420 ms | 780 ms |       0% | Pass     |
| 100 | 680 ms |  1.2 s |     0.2% | Pass     |
| 250 |  1.8 s |  3.1 s |       3% | Fail     |

In this example, the measured safe capacity is 100 VUs. Optimize or scale before claiming 250 VUs.

## 6. Monitor the server during the hold period

Watch CPU, memory, PHP workers, database connections, slow queries, cache hit rate, `429` responses,
`5xx` responses, and application logs. A test can have acceptable timings for a short period while queues
or connections keep growing, so a steady hold period matters.

## 7. Live-site safety

- Prefer a staging environment with production-like data and infrastructure.
- Obtain approval before testing a live site or a third-party service.
- Start with 1 to 10 VUs and stop when errors or latency rise sharply.
- Avoid login, checkout, payment, email, SMS, inventory, and other write endpoints in a generic test.
- CDN, WAF, and rate limits can return `429` or cached responses and hide application capacity.
- A local test measures the local machine; it does not prove production capacity.
- Run the load generator on a different machine for a reliable production-like result.

For GoFly storefront testing, use `storefront-browse.k6.js`; it knows the project-specific product and
offer API paths. Use `generic-website.k6.js` for other sites.
