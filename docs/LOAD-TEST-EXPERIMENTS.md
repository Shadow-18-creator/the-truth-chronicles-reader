# Load-Testing Experiment Plan (Truth Chronicles Stack)

Maps standard multi-worker and database load-testing experiments directly to **this project's real stack** (**TanStack Start + Nitro / Cloudflare Workers + Supabase PostgreSQL** — instead of Python Uvicorn/SQLite).

## Experiment Matrix

| Experiment | Truth Chronicles Equivalent | What It Establishes |
|---|---|---|
| **1 Worker** | Single local `vite dev` / single Node/Wrangler process | Baseline latency, throughput, & RAM |
| **2 Workers** | 2 local Node/Wrangler instances behind a proxy | Horizontal multiprocessing gain |
| **4 Workers** | 4 instances or Cloudflare Workers staging deploy | Scaling curve & saturation point |
| **Local Cache vs DB** | `room-memory-cache` hit vs live Supabase PostgreSQL read | Database bottleneck isolation |
| **Connection Pooling** | Direct port `5432` vs **Supabase Transaction Pooler (`6543`)** | Connection efficiency under burst |
| **Remote Load Generator** | Run `k6` from a separate VM / GitHub Actions / k6 Cloud | Removes local-machine CPU contention bias |

## Metrics to Record Per Run

- **CPU utilization** (%)
- **RAM consumption** (MB peak / steady-state)
- **Open TCP connections** (app server + Postgres `pg_stat_activity`)
- **Event-loop lag** (`perf_hooks.monitorEventLoopDelay()` on Node)
- **Database query latency** (Supabase Dashboard → Query Performance / `EXPLAIN ANALYZE`)
- **Separate error counters** (built directly into `tests/load/crashtest.js`):
  - `http_5xx_errors` — application/server crashes
  - `connection_errors` — TCP resets, refused sockets, or timeouts (`status === 0`)

## Quick Run (Separates `http_5xx_errors` vs `connection_errors`)

```powershell
# Keep request mix, duration, and VU stages fixed across experiments:
k6 run -e BASE_URL=http://127.0.0.1:3000 --stage 10s:10 --stage 10s:30 --stage 10s:60 --stage 10s:100 tests/load/crashtest.js
```

## Baseline Recorded (`2027-01-01`, 1 local Vite SSR process)

| VUs | Total Reqs | Throughput | Avg | Median | p(95) | `http_5xx_errors` | `connection_errors` |
|---|---|---|---|---|---|---|---|
| `10 → 100` (`42s`) | `4,995` | `118.80 req/s` | `117.64ms` | `61.63ms` | `531.92ms` | `0` | `0` |

*In-process benchmark (`tests/high-scale-load.test.ts` on `a7e2545`):*
- `160,000` rate-limit checks: **`139.1ms`** (`~1,150,351 ops/s`, up from `18,033.9ms`)
- `50,000` cached stream reads: **`25.4ms`** (`50` upstream fetches)
- `50,000` heavy AI/lore tasks: **`377.9ms`** (`~132,323 tasks/s`)
