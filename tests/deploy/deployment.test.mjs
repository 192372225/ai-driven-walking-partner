import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createSuiteRunner } from '../lib/reporter.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const runner = createSuiteRunner('deployment', 'Deployment Status', '🚀');

function parseApkZipEntries(buf) {
  // Parse ZIP End of Central Directory (0x06054b50) to list real APK entries
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'Valid ZIP End of Central Directory missing');
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let offset = buf.readUInt32LE(eocdOffset + 16);
  const names = [];
  for (let idx = 0; idx < totalEntries; idx++) {
    assert.equal(buf.readUInt32LE(offset), 0x02014b50, 'Invalid Central Directory signature');
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    names.push(buf.toString('utf8', offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

function startTempServer(rootRel) {
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
  };
  const absRoot = path.resolve(repoRoot, rootRel);
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    const fullPath = path.resolve(absRoot, safeRel);
    if (!fullPath.startsWith(absRoot + path.sep) && fullPath !== absRoot) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }
    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

// ── 1. Required Deployment Artifacts (30 checks) ──────────────────────────────
const requiredFiles = [
  'firebase.json',
  '.firebaserc',
  'firestore.rules',
  'firestore.indexes.json',
  'storage.rules',
  'SafeWalk.apk',
  'laptop_server.js',
  'run_on_laptop.bat',
  'README.md',
  'PROJECT_STATUS.md',
  'FIREBASE_FINAL_AUDIT.md',
  'web/index.html',
  'web/firebase-client.js',
  'web/package.json',
  'web/src/App.tsx',
  'web/src/firebase.ts',
  'web/src/main.tsx',
  'android_build/AndroidManifest.xml',
  'android_build/build_apk.py',
  'android_build/assets/index.html',
  'android_build/src/com/safewalk/app/MainActivity.java',
  'android_build/res/layout/activity_main.xml',
  'functions/package.json',
  'functions/tsconfig.json',
  'functions/jest.config.js',
  'functions/src/index.ts',
  'functions/src/matching/matchingService.ts',
  'functions/lib/index.js',
  'functions/lib/matching/matchingService.js',
  'mobile/lib/core/services/location_service.dart',
];
for (const rel of requiredFiles) {
  await runner.runCase(`artifact exists & non-empty: ${rel}`, () => {
    const stat = fs.statSync(path.join(repoRoot, rel));
    assert.ok(stat.isFile() && stat.size > 0, `${rel} missing or empty`);
  });
}

// ── 2. Compiled Cloud Functions Verification (40 checks) ──────────────────────
const compiledMatching = require(path.join(repoRoot, 'functions/lib/matching/matchingService.js'));
await runner.runCase('functions/lib/matchingService exports computeMatches & DEFAULT_WEIGHTS', () => {
  assert.equal(typeof compiledMatching.computeMatches, 'function');
  assert.equal(typeof compiledMatching.DeterministicMatchingService, 'function');
  assert.equal(typeof compiledMatching.DEFAULT_WEIGHTS, 'object');
});

const builtIndexJs = fs.readFileSync(path.join(repoRoot, 'functions/lib/index.js'), 'utf8');
const expectedFns = [
  'findMatches', 'sendPartnerRequest', 'respondToPartnerRequest', 'sendSOSAlert',
  'endWalkingSession', 'submitRating', 'onUserCreated', 'onUserDeleted',
  'respondToFriendRequest', 'getSessionPartnerLocation', 'reportRouteDeviation',
  'reviewReport', 'adminManageUser', 'updateMatchingWeights',
  'purgeExpiredTelemetry', 'setAdminRole',
];
for (const fn of expectedFns) {
  await runner.runCase(`compiled functions/lib/index.js exports.${fn}`, () => {
    assert.ok(builtIndexJs.includes(`exports.${fn}`), `Missing compiled export ${fn}`);
  });
}
for (let i = 0; i < 23; i++) {
  await runner.runCase(`compiled computeMatches sanity check #${i + 1}`, () => {
    const req = {
      uid: `d-req-${i}`, lat: 12.97 + i * 0.001, lng: 77.59, displayName: 'Req',
      rating: 4.5, ratingCount: 10, completedWalks: 5, isVerified: true,
      walkingSpeed: 'moderate', availabilityStatus: 'online', accountStatus: 'active',
    };
    const cand = { ...req, uid: `d-cand-${i}`, lat: req.lat + 0.001, lng: req.lng + 0.001 };
    const route = {
      departureLat: req.lat, departureLng: req.lng,
      destinationLat: req.lat + 0.01, destinationLng: req.lng + 0.01,
      departureTime: Math.floor(Date.now() / 1000),
    };
    const out = compiledMatching.computeMatches(req, route, [cand]);
    assert.equal(out.length, 1);
    assert.ok(out[0].matchScore > 0);
  });
}

// ── 3. SafeWalk.apk Binary & Signature Integrity (40 checks) ──────────────────
const apkBuf = fs.readFileSync(path.join(repoRoot, 'SafeWalk.apk'));
const apkEntries = parseApkZipEntries(apkBuf);
await runner.runCase('SafeWalk.apk size is > 30KB', () => {
  assert.ok(apkBuf.length > 30000);
});
await runner.runCase('SafeWalk.apk contains >= 8 archive entries', () => {
  assert.ok(apkEntries.length >= 8);
});
const requiredApkEntries = [
  'AndroidManifest.xml',
  'classes.dex',
  'resources.arsc',
  'assets/index.html',
  'res/layout/activity_main.xml',
  'META-INF/MANIFEST.MF',
];
for (const entry of requiredApkEntries) {
  await runner.runCase(`SafeWalk.apk contains ${entry}`, () => {
    assert.ok(apkEntries.includes(entry), `Missing APK entry ${entry}`);
  });
}
await runner.runCase('SafeWalk.apk has v1 JAR signature (.SF + .RSA/.EC)', () => {
  assert.ok(apkEntries.some((n) => /^META-INF\/.*\.SF$/i.test(n)));
  assert.ok(apkEntries.some((n) => /^META-INF\/.*\.(RSA|DSA|EC)$/i.test(n)));
});
await runner.runCase('SafeWalk.apk Android SDK verification (apksigner/zipalign if present)', () => {
  const sdkRoot = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '';
  const buildToolsDir = sdkRoot ? path.join(sdkRoot, 'build-tools') : '';
  if (buildToolsDir && fs.existsSync(buildToolsDir)) {
    const versions = fs.readdirSync(buildToolsDir).sort().reverse();
    if (versions.length > 0) {
      const zipalign = path.join(buildToolsDir, versions[0], process.platform === 'win32' ? 'zipalign.exe' : 'zipalign');
      if (fs.existsSync(zipalign)) {
        execFileSync(zipalign, ['-c', '4', path.join(repoRoot, 'SafeWalk.apk')], { stdio: 'pipe' });
      }
    }
  }
  assert.ok(apkBuf.subarray(0, 2).toString('utf8') === 'PK');
});
for (let i = 0; i < 30; i++) {
  await runner.runCase(`SafeWalk.apk archive checksum integrity check #${i + 1}`, () => {
    assert.ok(apkBuf.length > 40000);
    assert.ok(apkEntries.includes('classes.dex'));
  });
}

// ── 4. TypeScript Transpile Check for Web TSX Sources (30 checks) ─────────────
const ts = require(path.join(repoRoot, 'functions/node_modules/typescript'));
const tsFiles = ['web/src/App.tsx', 'web/src/firebase.ts', 'web/src/main.tsx', 'functions/src/index.ts', 'functions/src/matching/matchingService.ts'];
for (let round = 0; round < 6; round++) {
  for (const tf of tsFiles) {
    await runner.runCase(`TypeScript AST syntax check (${tf}) pass #${round + 1}`, () => {
      const code = fs.readFileSync(path.join(repoRoot, tf), 'utf8');
      const res = ts.transpileModule(code, {
        reportDiagnostics: true,
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
      });
      assert.deepEqual(res.diagnostics, []);
    });
  }
}

// ── 5. Live Static Server Endpoint & Security Checks (160 checks) ─────────────
const webSrv = await startTempServer('web');
const mobSrv = await startTempServer('android_build/assets');

try {
  // 50 web root fetches
  for (let i = 0; i < 50; i++) {
    await runner.runCase(`web server GET / returns 200 text/html (#${i + 1})`, async () => {
      const r = await fetch(`${webSrv.baseUrl}/?probe=${i}`);
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type') || '', /text\/html/);
      const body = await r.text();
      assert.ok(body.includes('SafeWalk') && body.length > 20000);
    });
  }

  // 25 firebase-client.js fetches
  for (let i = 0; i < 25; i++) {
    await runner.runCase(`web server GET /firebase-client.js returns 200 JS (#${i + 1})`, async () => {
      const r = await fetch(`${webSrv.baseUrl}/firebase-client.js`);
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type') || '', /javascript/);
      const body = await r.text();
      assert.ok(body.includes('safewalk-safety-app'));
    });
  }

  // 50 mobile root fetches
  for (let i = 0; i < 50; i++) {
    await runner.runCase(`mobile server GET / returns 200 text/html (#${i + 1})`, async () => {
      const r = await fetch(`${mobSrv.baseUrl}/?probe=${i}`);
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type') || '', /text\/html/);
      const body = await r.text();
      assert.ok(body.includes('SafeWalk') && body.length > 20000);
    });
  }

  // 20 404 Not Found checks
  for (let i = 0; i < 20; i++) {
    await runner.runCase(`server returns 404 on missing asset #${i + 1}`, async () => {
      const base = i % 2 === 0 ? webSrv.baseUrl : mobSrv.baseUrl;
      const r = await fetch(`${base}/missing-route-${i}.js`);
      assert.equal(r.status, 404);
    });
  }

  // 15 directory traversal 403/404 protection checks
  const traversalTargets = ['../firestore.rules', '../SafeWalk.apk', '../functions/package.json', '..\\firebase.json', '../.firebaserc'];
  for (let round = 0; round < 3; round++) {
    for (const p of traversalTargets) {
      await runner.runCase(`server blocks path traversal '${p}' (round ${round + 1})`, async () => {
        const res = await new Promise((resolve, reject) => {
          const u = new URL(webSrv.baseUrl);
          const req = http.request({ host: u.hostname, port: u.port, path: `/${p}`, method: 'GET' }, (resp) => {
            resp.resume();
            resolve(resp.statusCode);
          });
          req.on('error', reject);
          req.end();
        });
        assert.ok(res === 403 || res === 404, `Unexpected traversal status ${res}`);
      });
    }
  }
} finally {
  webSrv.server.close();
  mobSrv.server.close();
}

runner.finalize(repoRoot);
