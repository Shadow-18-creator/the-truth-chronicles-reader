import http from "k6/http";
import { check, sleep } from "k6";

/**
 * Grafana k6 Sudden Traffic Spike Test for The Truth Chronicles Reader.
 *
 * Run:
 *   k6 run tests/load/spiketest.js
 *   k6 run -e BASE_URL=https://your-staging.example.com tests/load/spiketest.js
 */

const BASE_URL = (__ENV.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const ALLOW_PROD = __ENV.ALLOW_PROD === "true";
const ROOM_SLUG = __ENV.ROOM_SLUG || "the-boy-who-saw-the-truth";

if (!ALLOW_PROD && BASE_URL.includes("the-truth-chronicles-reader.lovable.app")) {
  throw new Error(
    "Refusing to run a spike test against production. Use a local/staging BASE_URL or pass -e ALLOW_PROD=true only with explicit approval.",
  );
}

export const options = {
  stages: [
    { duration: "10s", target: 200 },
    { duration: "10s", target: 2000 },
    { duration: "30s", target: 2000 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: [{ threshold: "rate<0.05", abortOnFail: true }],
    http_req_duration: [{ threshold: "p(95)<2500", abortOnFail: true }],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/sanctuary/${ROOM_SLUG}`);
  check(res, {
    "status is 200 or rate-limited (429)": (r) => r.status === 200 || r.status === 429,
  });
  sleep(1);
}
