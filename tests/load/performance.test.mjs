import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createSuiteRunner } from '../lib/reporter.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const runner = createSuiteRunner('load', 'Load Testing — Performance', '📊');

const { computeMatches, DEFAULT_WEIGHTS } = require(
  path.join(repoRoot, 'functions/lib/matching/matchingService.js')
);

function startStaticServer(rootRel) {
  const absRoot = path.resolve(repoRoot, rootRel);
  const indexHtml = fs.readFileSync(path.join(absRoot, 'index.html'));
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath === '/' || reqPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(indexHtml);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

// ── Part A: 200 Concurrent HTTP Burst Load Checks (100 web + 100 mobile) ──────
const webSrv = await startStaticServer('web');
const mobSrv = await startStaticServer('android_build/assets');

try {
  // 10 waves x 10 concurrent requests on Web UI = 100 checks
  for (let wave = 0; wave < 10; wave++) {
    const batch = Array.from({ length: 10 }, (_, idx) => {
      const id = wave * 10 + idx + 1;
      return runner.runCase(`web HTTP burst wave ${wave + 1} req #${id} (<250ms)`, async () => {
        const t0 = performance.now();
        const res = await fetch(`${webSrv.baseUrl}/?w=${wave}&i=${idx}`);
        const text = await res.text();
        const elapsed = performance.now() - t0;
        assert.equal(res.status, 200);
        assert.ok(text.length > 20000);
        assert.ok(elapsed < 250, `Web request took ${elapsed.toFixed(1)}ms`);
      });
    });
    await Promise.all(batch);
  }

  // 10 waves x 10 concurrent requests on Mobile WebView UI = 100 checks
  for (let wave = 0; wave < 10; wave++) {
    const batch = Array.from({ length: 10 }, (_, idx) => {
      const id = wave * 10 + idx + 1;
      return runner.runCase(`mobile HTTP burst wave ${wave + 1} req #${id} (<250ms)`, async () => {
        const t0 = performance.now();
        const res = await fetch(`${mobSrv.baseUrl}/?w=${wave}&i=${idx}`);
        const text = await res.text();
        const elapsed = performance.now() - t0;
        assert.equal(res.status, 200);
        assert.ok(text.length > 20000);
        assert.ok(elapsed < 250, `Mobile request took ${elapsed.toFixed(1)}ms`);
      });
    });
    await Promise.all(batch);
  }
} finally {
  webSrv.server.close();
  mobSrv.server.close();
}

// ── Part B: 100 AI Matching Engine Scale Benchmarks (up to 1000 candidates) ───
const requester = {
  uid: 'bench-req',
  lat: 12.9716,
  lng: 77.5946,
  displayName: 'Mani',
  rating: 4.9,
  ratingCount: 30,
  completedWalks: 20,
  isVerified: true,
  walkingSpeed: 'moderate',
  availabilityStatus: 'online',
  accountStatus: 'active',
};

const route = {
  departureLat: 12.9716,
  departureLng: 77.5946,
  destinationLat: 12.985,
  destinationLng: 77.61,
  departureTime: Math.floor(Date.now() / 1000),
};

const speeds = ['slow', 'moderate', 'fast'];
for (let i = 0; i < 100; i++) {
  const poolSize = 100 + (i % 10) * 100; // 100..1000 candidates
  const pool = Array.from({ length: poolSize }, (_, k) => ({
    uid: `cand-${k}`,
    lat: 12.9716 + (((k % 41) - 20) * 0.0012),
    lng: 77.5946 + (((Math.floor(k / 41) % 41) - 20) * 0.0012),
    displayName: `Walker ${k}`,
    rating: 3.5 + (k % 15) * 0.1,
    ratingCount: 3 + (k % 25),
    completedWalks: k % 30,
    isVerified: k % 3 !== 0,
    walkingSpeed: speeds[k % 3],
    availabilityStatus: k % 11 === 0 ? 'offline' : 'online',
    accountStatus: k % 23 === 0 ? 'suspended' : 'active',
  }));

  await runner.runCase(`matching benchmark #${i + 1} (${poolSize} candidates, <50ms)`, () => {
    const t0 = performance.now();
    const matches = computeMatches(requester, route, pool, DEFAULT_WEIGHTS, 10, 5000);
    const elapsed = performance.now() - t0;
    assert.ok(elapsed < 50, `computeMatches took ${elapsed.toFixed(2)}ms`);
    assert.ok(matches.length > 0 && matches.length <= 10);
    for (let j = 1; j < matches.length; j++) {
      assert.ok(matches[j - 1].matchScore >= matches[j].matchScore);
    }
  });
}

runner.finalize(repoRoot);
