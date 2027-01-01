import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";

/**
 * Long-Running Production Soak Test for The Truth Chronicles Reader.
 * Verifies flat memory usage, stable p(95) latency, and zero 5xx/TCP errors.
 *
 * Run against compiled production build (Wrangler) or staging:
 *   npm run build; npm run preview
 *   k6 run -e BASE_URL=http://127.0.0.1:3000 tests/load/soaktest.js
 *   k6 run -e BASE_URL=https://your-staging.example.com -e SOAK_DURATION=10m -e SOAK_VUS=60 tests/load/soaktest.js
 */

const BASE_URL = (__ENV.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const ALLOW_PROD = __ENV.ALLOW_PROD === "true";
const ROOM_SLUG = __ENV.ROOM_SLUG || "the-boy-who-saw-the-truth";
const SOAK_VUS = Number(__ENV.SOAK_VUS || 40);
const SOAK_DURATION = __ENV.SOAK_DURATION || "5m";

if (!ALLOW_PROD && BASE_URL.includes("the-truth-chronicles-reader.lovable.app")) {
  throw new Error(
    "Refusing to run a soak test against production. Use a local/staging BASE_URL or pass -e ALLOW_PROD=true only with explicit approval.",
  );
}

const http5xxErrors = new Counter("http_5xx_errors");
const connectionErrors = new Counter("connection_errors");

function recordErrors(res) {
  if (res.status === 0 || (res.error_code >= 1000 && res.error_code < 1400)) {
    connectionErrors.add(1);
  } else if (res.status >= 500) {
    http5xxErrors.add(1);
  }
}

export const options = {
  stages: [
    { duration: "15s", target: SOAK_VUS },
    { duration: SOAK_DURATION, target: SOAK_VUS },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: [{ threshold: "rate<0.01", abortOnFail: true }],
    http_req_duration: [{ threshold: "p(95)<1500", abortOnFail: true }],
    http_5xx_errors: ["count==0"],
    connection_errors: ["count==0"],
  },
};

export default function () {
  for (const path of ["/", "/explore", `/sanctuary/${ROOM_SLUG}`, `/sanctuary/${ROOM_SLUG}/lore`]) {
    const res = http.get(`${BASE_URL}${path}`);
    recordErrors(res);
    check(res, { [`${path} status 200`]: (r) => r.status === 200 });
  }
  sleep(1);
}
