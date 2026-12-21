/**
 * PRO-01 (BugBountyTracker) k6 Performance Smoke Test (SRS NFR-01 / NFR-02).
 *
 * Run locally once API + PostgreSQL are started:
 *   BASE_URL=http://127.0.0.1:3001 k6 run apps/api/test/perf/k6-smoke.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:3001';

export default function () {
  const health = http.get(`${BASE_URL}/api/v1/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const programs = http.get(`${BASE_URL}/api/v1/public/programs`);
  check(programs, { 'public programs 200': (r) => r.status === 200 });

  sleep(0.5);
}
