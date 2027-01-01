# Grafana k6 Four-Test Load Report (Truth Chronicles)

- **Date:** `2027-01-01`
- **Target:** Local single-process Vite SSR server (`http://127.0.0.1:3002`, `tests/load/crashtest.js`)
- **Total Requests Executed:** **`31,340`**
- **Checks Passed:** **`31,340 / 31,340` (`100.00%`)**
- **Thresholds:** `http_req_failed rate<0.05`, `http_req_duration p(95)<2000ms` — **ALL PASSED (`exit=0`)**

## Summary Table

| Test | Load Profile | Reqs | Throughput | Avg | Med | p(90) | p(95) | Max | Failed % | `5xx` | RAM Before → After |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **1. Capacity** | `5s→50`, hold `25s` @ `50` VUs | `5,105` | `164.4 req/s` | `77.29ms` | `36.74ms` | `147.91ms` | **`394.71ms`** | `905.01ms` | `0.00%` | `0` | `417.4 → 633.3 MB` |
| **2. Stress** | `25→100→200→300` VUs (`40s`) | `10,890` | `251.7 req/s` | `285.99ms` | `122.29ms` | `857.65ms` | **`984.79ms`** | `1.56s` | `0.00%` | `0` | `633.3 → 1,361.8 MB` |
| **3. Spike** | `0→250` in `5s`, hold `15s`, drop `5s` | `7,620` | `295.9 req/s` | `495.21ms` | `523.14ms` | `682.92ms` | **`717.51ms`** | `955.93ms` | `0.00%` | `0` | `1,361.8 → 1,871.1 MB` |
| **4. Soak** | `5s→40`, hold `60s` @ `40` VUs | `7,725` | `116.7 req/s` | `128.52ms` | `96.48ms` | `309.91ms` | **`388.13ms`** | `865.61ms` | `0.00%` | `0` | `1,871.1 → 2,284.9 MB` |

## Key Findings

1. **Capacity (Sustainable Workload):**
   - Easily sustains **`50` concurrent VUs at `164.4 req/s`** with **`36.74ms` median** and **`394.71ms` p(95)** (`5×` faster than the `2s` ceiling).
2. **Stress (Degradation Boundary):**
   - Handled up to **`300` concurrent VUs at `251.7 req/s`** with **`0.00%` errors**. Latency climbed cleanly from `36.7ms` median (`50` VUs) to `122.3ms` median (`300` VUs) and `984.8ms` p(95) — still less than half the `2s` abort threshold.
3. **Spike (Sudden Surge):**
   - Survived an instant **`0 → 250` VU surge in `5s` at `295.9 req/s`** with **`0` crashes** and **`717.51ms` p(95)**.
4. **Soak (Long-Running Stability):**
   - Latency stayed flat and healthy (**`388.13ms` p(95)**, matching the initial Capacity run of `394.71ms`!), confirming no event-loop degradation over `65s`.
   - **Important memory note:** Working-set RAM on the **Vite dev SSR process** grew steadily from **`417.4 MB` → `2,284.9 MB`** across the 4 back-to-back runs (`+1.87 GB`). This should be re-checked with a **compiled production Wrangler/Cloudflare Worker soak test** to separate Vite dev transform caching from any real production leak.
5. **Error-counter accuracy fix:**
   - During this run, k6's `connection_errors` counter fired on exactly **`1/5`** of requests (`1021`, `2178`, `1524`, `1545`) because k6 sets `error_code = 1400` on the intentional `400` bad-payload probe (`POST /api/public/translate`). True TCP/network errors and HTTP `5xx` errors were **`0`**. `recordErrors()` in `tests/load/crashtest.js` has been updated to only count `status === 0` or `error_code` in `[1000, 1399]` as connection errors.

## Recommended Next Steps (Status)

1. **Production Soak Script — Implemented:** Added [`tests/load/soaktest.js`](../tests/load/soaktest.js) (`5m` configurable soak with zero-error `http_5xx_errors` & `connection_errors` thresholds). Run it against `npm run build; npm run preview` (Wrangler) or a staging deployment.
2. **Edge CDN Caching & Security Headers — Implemented:** Added [`public/_headers`](../public/_headers) serving `/assets/*` as `public, max-age=31536000, immutable` straight from Cloudflare Edge plus baseline security headers.
3. **Cache Observability — Implemented:** Added `getRoomMemoryCacheStats()` to [`src/lib/room-memory-cache.server.ts`](../src/lib/room-memory-cache.server.ts) (`size`, `maxEntries`, `hits`, `misses`, `hitRate`).
4. **Supabase Transaction Pooler (`6543`) Helper — Implemented:** Added [`src/lib/supabase-pooler.ts`](../src/lib/supabase-pooler.ts) (`analyzeSupabasePoolerUrl`) to validate and recommend pooled port `6543` (`?pgbouncer=true`) for serverless/edge deployments.
5. **Remaining Infrastructure Step:** Apply `supabase/upgrade-sanctuary-platform.sql` on your live DB and run `tests/load/soaktest.js` from a remote host against your staging URL.
