import http from "k6/http";
import { check, group, sleep } from "k6";
import { Counter } from "k6/metrics";

const http5xxErrors = new Counter("http_5xx_errors");
const connectionErrors = new Counter("connection_errors");

function recordErrors(res) {
  if (res.status === 0 || (res.error_code >= 1000 && res.error_code < 1400)) {
    connectionErrors.add(1);
  } else if (res.status >= 500) {
    http5xxErrors.add(1);
  }
}

/**
 * Grafana k6 Breakpoint / Crash Test for The Truth Chronicles Reader.
 *
 * SAFETY: Defaults to local dev/staging (http://127.0.0.1:3000) and refuses
 * to target production unless ALLOW_PROD=true is explicitly set.
 *
 * Run:
 *   k6 run tests/load/crashtest.js
 *   k6 run -e BASE_URL=https://your-staging.example.com tests/load/crashtest.js
 *   k6 run -e MODE=extreme -e BASE_URL=http://127.0.0.1:3000 tests/load/crashtest.js
 */

const BASE_URL = (__ENV.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const ALLOW_PROD = __ENV.ALLOW_PROD === "true";
const MODE = (__ENV.MODE || "standard").toLowerCase();
const ROOM_SLUG = __ENV.ROOM_SLUG || "the-boy-who-saw-the-truth";
const BEARER_TOKEN = __ENV.BEARER_TOKEN || "";

if (!ALLOW_PROD && BASE_URL.includes("the-truth-chronicles-reader.lovable.app")) {
  throw new Error(
    "Refusing to run a crash test against production. Use a local/staging BASE_URL or pass -e ALLOW_PROD=true only with explicit approval.",
  );
}

export const options = {
  stages:
    MODE === "extreme"
      ? [
          { duration: "2m", target: 100 },
          { duration: "2m", target: 500 },
          { duration: "2m", target: 1000 },
          { duration: "2m", target: 2500 },
          { duration: "2m", target: 5000 },
        ]
      : [
          { duration: "1m", target: 25 },
          { duration: "1m", target: 100 },
          { duration: "1m", target: 250 },
          { duration: "1m", target: 500 },
          { duration: "1m", target: 1000 },
        ],

  thresholds: {
    http_req_failed: [{ threshold: "rate<0.05", abortOnFail: true }],
    http_req_duration: [{ threshold: "p(95)<2000", abortOnFail: true }],
  },
};

export default function () {
  const headers = BEARER_TOKEN ? { Authorization: `Bearer ${BEARER_TOKEN}` } : {};

  group("Public pages", () => {
    const home = http.get(`${BASE_URL}/`, { headers });
    recordErrors(home);
    check(home, { "home status 200": (r) => r.status === 200 });

    const explore = http.get(`${BASE_URL}/explore`, { headers });
    recordErrors(explore);
    check(explore, { "explore status 200": (r) => r.status === 200 });

    const sanctuary = http.get(`${BASE_URL}/sanctuary/${ROOM_SLUG}`, { headers });
    recordErrors(sanctuary);
    check(sanctuary, { "sanctuary status 200": (r) => r.status === 200 });

    const lore = http.get(`${BASE_URL}/sanctuary/${ROOM_SLUG}/lore`, { headers });
    recordErrors(lore);
    check(lore, { "lore graph status 200": (r) => r.status === 200 });
  });

  group("API validation & rate-limit resilience", () => {
    // Sends a deliberately malformed payload to verify fast 4xx rejection (no 5xx crashes).
    const translateBad = http.post(`${BASE_URL}/api/public/translate`, JSON.stringify({}), {
      headers: { ...headers, "Content-Type": "application/json" },
      responseCallback: http.expectedStatuses(400, 429),
    });
    recordErrors(translateBad);
    check(translateBad, {
      "translate rejects bad payload cleanly (400/429)": (r) =>
        r.status === 400 || r.status === 429,
    });
  });

  sleep(1);
}
