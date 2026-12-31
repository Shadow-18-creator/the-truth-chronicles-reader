# Grafana k6 Load & Breakpoint Tests

These scripts stress-test **The Truth Chronicles Reader** on **local or staging** environments. Both scripts refuse to run against live production (`the-truth-chronicles-reader.lovable.app`) unless `-e ALLOW_PROD=true` is explicitly passed.

## 1. Install k6

- **Windows:** `winget install k6 --source winget`
- **macOS:** `brew install k6`
- **Docker:** `docker pull grafana/k6`

## 2. Run Locally (against `npm run preview` or `npm run dev`)

```powershell
# Start the app first in another terminal:
npm run build; npm run preview -- --port 3000

# Gradual breakpoint / crash test (25 -> 100 -> 250 -> 500 -> 1000 VUs)
k6 run tests/load/crashtest.js

# Extreme breakpoint test (100 -> 500 -> 1000 -> 2500 -> 5000 VUs)
k6 run -e MODE=extreme tests/load/crashtest.js

# Sudden traffic spike test (0 -> 2000 VUs in 20s)
k6 run tests/load/spiketest.js
```

## 3. Run Against Staging

```powershell
k6 run -e BASE_URL=https://your-staging.example.com tests/load/crashtest.js
```

Optional environment variables:

- `ROOM_SLUG` — target sanctuary slug (default: `the-boy-who-saw-the-truth`)
- `BEARER_TOKEN` — optional Supabase JWT for testing authenticated routes
- `MODE` — `standard` (default) or `extreme`
- `ALLOW_PROD` — set `true` only with explicit approval

## 4. Reading Results

- **Breaking point:** note the active **VUs** right when `http_req_failed` exceeds **5%** or `p(95)` exceeds **2000ms** (the test aborts automatically via `abortOnFail: true`).
- **Expected 4xx responses:** malformed API probe checks expect `400` or `429` cleanly—not `5xx` errors.
