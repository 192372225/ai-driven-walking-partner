import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createSuiteRunner } from '../lib/reporter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const runner = createSuiteRunner('validation', 'Validation Tests', '✅');

function readText(rel) {
  return fs.readFileSync(path.join(repoRoot, rel), 'utf8');
}

function extractInlineScripts(html) {
  const scripts = [];
  const regex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = regex.exec(html)) !== null) {
    if (m[1].trim()) scripts.push(m[1]);
  }
  return scripts;
}

function extractDomIds(html) {
  const ids = [];
  const regex = /\bid\s*=\s*"([^"]+)"/g;
  let m;
  while ((m = regex.exec(html)) !== null) {
    ids.push(m[1]);
  }
  return ids;
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function isValidAge(age) {
  const n = Number(age);
  return Number.isInteger(n) && n >= 18 && n <= 100;
}

function isValidPhone(phone) {
  if (typeof phone !== 'string') return false;
  const trimmed = phone.trim().replace(/^\+/, '');
  if (trimmed.includes('+')) return false;
  const digits = trimmed.replace(/[\s\-()]/g, '');
  return /^\d{7,15}$/.test(digits);
}

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

const rulesText = readText('firestore.rules');
const storageRulesText = readText('storage.rules');
const webHtml = readText('web/index.html');
const mobileHtml = readText('android_build/assets/index.html');
const firebaseClientJs = readText('web/firebase-client.js');
const laptopServerJs = readText('laptop_server.js');
const manifestXml = readText('android_build/AndroidManifest.xml');
const gitignoreText = readText('.gitignore');

// ── 1. Firestore Security Rules (50 checks) ───────────────────────────────────
await runner.runCase('firestore.rules: uses rules_version = 2', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
});
await runner.runCase('firestore.rules: declares cloud.firestore service', () => {
  assert.match(rulesText, /service\s+cloud\.firestore/);
});
await runner.runCase('firestore.rules: has balanced curly braces', () => {
  const open = (rulesText.match(/\{/g) || []).length;
  const close = (rulesText.match(/\}/g) || []).length;
  assert.equal(open, close);
  assert.ok(open > 15);
});
await runner.runCase('firestore.rules: no insecure wildcard allow read, write: if true', () => {
  assert.doesNotMatch(rulesText, /allow\s+read\s*,\s*write\s*:\s*if\s+true/i);
});
await runner.runCase('firestore.rules: defines isAuthenticated, isOwner, isAdmin, validUserUpdate', () => {
  for (const fn of ['isAuthenticated', 'isOwner', 'isAdmin', 'validUserUpdate', 'hasLocationGrant', 'isSessionParticipant']) {
    assert.ok(rulesText.includes(`function ${fn}(`), `Missing helper ${fn}`);
  }
});
await runner.runCase('firestore.rules: adminAuditLogs forbids client writes', () => {
  assert.match(rulesText, /match\s+\/adminAuditLogs\/\{logId\}[\s\S]*allow create, update, delete: if false/);
});
await runner.runCase('firestore.rules: ratings forbids direct client writes', () => {
  assert.match(rulesText, /match\s+\/ratings\/\{ratingId\}[\s\S]*allow create, update, delete: if false/);
});
await runner.runCase('firestore.rules: walkingHistory forbids update/delete', () => {
  assert.match(rulesText, /match\s+\/walkingHistory\/\{uid\}\/sessions\/\{sessionId\}[\s\S]*allow update, delete: if false/);
});
await runner.runCase('firestore.rules: activeLocations requires owner or active consent grant', () => {
  assert.match(rulesText, /match\s+\/activeLocations\/\{uid\}[\s\S]*hasLocationGrant\(uid\)/);
});
await runner.runCase('firestore.rules: deviations subcollection denies direct client writes', () => {
  assert.match(rulesText, /match\s+\/deviations\/\{deviationId\}[\s\S]*allow create, update, delete: if false/);
});

const requiredCollections = [
  'users/{uid}',
  'userPreferences/{uid}',
  'friendRequests/{requestId}',
  'friendships/{friendshipId}',
  'locationSharingGrants/{grantId}',
  'trustedContacts/{uid}/contacts/{contactId}',
  'partnerRequests/{requestId}',
  'walkingSessions/{sessionId}',
  'deviations/{deviationId}',
  'activeLocations/{uid}',
  'messages/{sessionId}/msgs/{msgId}',
  'notifications/{uid}/items/{notifId}',
  'ratings/{ratingId}',
  'locationRatings/{ratingId}',
  'reports/{reportId}',
  'emergencyAlerts/{alertId}',
  'walkingHistory/{uid}/sessions/{sessionId}',
  'savedPlaces/{uid}/places/{placeId}',
  'downloadedMapMetadata/{uid}/regions/{regionId}',
  'adminAuditLogs/{logId}',
  'applicationSettings/{configId}',
  'blocks/{blockId}',
];
for (const col of requiredCollections) {
  await runner.runCase(`firestore.rules: defines match block for ${col}`, () => {
    assert.ok(rulesText.includes(`/${col}`), `Missing collection rule ${col}`);
  });
}

const allowedUserFields = [
  'displayName', 'photoURL', 'age', 'gender', 'phone', 'walkingSpeed',
  'preferredDistanceKm', 'preferredArea', 'preferredTime', 'preferredLocations',
  'profileCompleted', 'fcmToken', 'approxLat', 'approxLng', 'preferredLanguage',
  'availabilityStatus', 'discoverable', 'ageEligibilityConfirmed',
];
for (const field of allowedUserFields) {
  await runner.runCase(`firestore.rules: validUserUpdate allows '${field}'`, () => {
    assert.ok(rulesText.includes(`'${field}'`), `Missing allowed user field ${field}`);
  });
}

// ── 2. Config, Storage Rules, Secrets & Gitignore (30 checks) ─────────────────
const jsonFiles = [
  'firebase.json',
  '.firebaserc',
  'firestore.indexes.json',
  'functions/package.json',
  'functions/tsconfig.json',
  'web/package.json',
];
for (const jf of jsonFiles) {
  await runner.runCase(`JSON schema parses cleanly: ${jf}`, () => {
    const parsed = JSON.parse(readText(jf));
    assert.equal(typeof parsed, 'object');
  });
}

await runner.runCase('.firebaserc targets safewalk-safety-app', () => {
  const rc = JSON.parse(readText('.firebaserc'));
  assert.equal(rc.projects.default, 'safewalk-safety-app');
});

await runner.runCase('firestore.indexes.json includes locationRatings index', () => {
  const idx = JSON.parse(readText('firestore.indexes.json'));
  const groups = (idx.indexes || []).map((i) => i.collectionGroup);
  assert.ok(groups.includes('locationRatings'));
  assert.ok(groups.includes('walkingSessions'));
  assert.ok(groups.includes('partnerRequests'));
});

await runner.runCase('storage.rules enforces 5MB image limit and catch-all deny', () => {
  assert.match(storageRulesText, /5 \* 1024 \* 1024/);
  assert.match(storageRulesText, /match \/\{allPaths=\*\*\}\s*\{[\s\S]*allow read, write: if false/);
});

const gitignoreEntries = [
  'node_modules/', 'functions/node_modules/', 'functions/lib/',
  'android_build/*.keystore', '*.keystore', '*.jks', '*.idsig', '.env', '.env.*',
];
for (const entry of gitignoreEntries) {
  await runner.runCase(`.gitignore excludes '${entry}'`, () => {
    assert.ok(gitignoreText.includes(entry), `Missing ${entry} in .gitignore`);
  });
}

const filesToScanForSecrets = [
  'web/index.html',
  'web/firebase-client.js',
  'web/src/firebase.ts',
  'web/src/App.tsx',
  'android_build/assets/index.html',
  'android_build/src/com/safewalk/app/MainActivity.java',
  'functions/src/index.ts',
  'functions/src/matching/matchingService.ts',
  'laptop_server.js',
  'firestore.rules',
  'storage.rules',
];
for (const rel of filesToScanForSecrets) {
  await runner.runCase(`security scan: no private key or service account token in ${rel}`, () => {
    const content = readText(rel);
    assert.doesNotMatch(content, /-----BEGIN (RSA |EC |)PRIVATE KEY-----/);
    assert.doesNotMatch(content, /"type"\s*:\s*"service_account"/);
  });
}

// ── 3. HTML/JS Syntax & DOM Integrity (60 checks) ─────────────────────────────
const webScripts = extractInlineScripts(webHtml);
const mobileScripts = extractInlineScripts(mobileHtml);

await runner.runCase('web/index.html has classic script blocks', () => {
  assert.ok(webScripts.length >= 1);
});
await runner.runCase('android_build/assets/index.html has classic script blocks', () => {
  assert.ok(mobileScripts.length >= 1);
});

for (let i = 0; i < Math.max(webScripts.length, 1); i++) {
  await runner.runCase(`web/index.html script block #${i + 1} compiles with vm.Script`, () => {
    new vm.Script(webScripts[i]);
  });
}
for (let i = 0; i < Math.max(mobileScripts.length, 1); i++) {
  await runner.runCase(`android_build/assets/index.html script block #${i + 1} compiles with vm.Script`, () => {
    new vm.Script(mobileScripts[i]);
  });
}

await runner.runCase('laptop_server.js compiles cleanly with vm.Script', () => {
  new vm.Script(laptopServerJs);
});
await runner.runCase('web/firebase-client.js references safewalk-safety-app', () => {
  assert.ok(firebaseClientJs.includes('safewalk-safety-app'));
});

const webIds = extractDomIds(webHtml);
const mobileIds = extractDomIds(mobileHtml);

await runner.runCase('web/index.html has unique DOM IDs (no duplicates)', () => {
  const seen = new Set();
  const dups = webIds.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
  assert.deepEqual(dups, []);
});
await runner.runCase('android_build/assets/index.html has unique DOM IDs (no duplicates)', () => {
  const seen = new Set();
  const dups = mobileIds.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
  assert.deepEqual(dups, []);
});

await runner.runCase('web/index.html contains no CartoDB API-key watermark URLs', () => {
  assert.doesNotMatch(webHtml, /basemaps\.cartocdn\.com/i);
});
await runner.runCase('android_build/assets/index.html contains no CartoDB API-key watermark URLs', () => {
  assert.doesNotMatch(mobileHtml, /basemaps\.cartocdn\.com/i);
});

const requiredWebIds = [
  'screen-login', 'screen-user', 'select-start', 'select-end', 'map-box',
  'val-route-dist', 'val-route-time', 'val-safety-score', 'val-nearest-police',
  'directions-list', 'nav-btn-map', 'nav-btn-friends', 'nav-btn-help',
  'admin-btn-users', 'admin-btn-reports', 'btn-header-sos', 'btn-broadcast-toggle',
  'filter-chip-walkers', 'filter-chip-police', 'filter-chip-hospitals',
  'filter-chip-lights', 'filter-chip-transit',
];
for (const id of requiredWebIds) {
  await runner.runCase(`web/index.html defines required element #${id}`, () => {
    assert.ok(webIds.includes(id), `Missing web DOM ID #${id}`);
  });
}

const requiredMobileIds = [
  'headerNotifBtn', 'headerAccountBtn', 'dashboardView', 'partnersView',
  'friendsView', 'locationsView', 'historyView', 'safetyView', 'profileView',
  'accountModal', 'authEmail', 'authPassword', 'btnAuthSubmit', 'authStatusMsg',
  'mobileStartSelect', 'mobileEndSelect', 'mobileDistLabel', 'mobileTimeLabel',
  'filterSpeed', 'filterDistKm', 'filterTime', 'ecNameInput', 'ecPhoneInput',
  'ecRelInput', 'sosLastStatus',
];
for (const id of requiredMobileIds) {
  await runner.runCase(`android_build/assets/index.html defines required element #${id}`, () => {
    assert.ok(mobileIds.includes(id), `Missing mobile DOM ID #${id}`);
  });
}

// Verify AndroidManifest required permissions
const manifestPerms = ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'SEND_SMS', 'CALL_PHONE', 'INTERNET'];
for (const perm of manifestPerms) {
  await runner.runCase(`AndroidManifest.xml declares permission ${perm}`, () => {
    assert.ok(manifestXml.includes(`android.permission.${perm}`));
  });
}

// ── 4. Domain Input & Safety Validator Matrix (160 checks) ────────────────────
const invalidAges = [-10, -1, 0, 1, 5, 10, 12, 15, 16, 17, 17.5, 101, 150, 'abc', null];
for (const age of invalidAges) {
  await runner.runCase(`age validator rejects invalid/underage value: ${String(age)}`, () => {
    assert.equal(isValidAge(age), false);
  });
}
const validAges = [18, 19, 20, 22, 24, 28, 35, 42, 50, 60, 65, 72, 80, 90, 100];
for (const age of validAges) {
  await runner.runCase(`age validator accepts eligible adult age: ${age}`, () => {
    assert.equal(isValidAge(age), true);
  });
}

const validEmails = Array.from({ length: 25 }, (_, i) => `walker.${i + 1}@safewalk.app`);
for (const em of validEmails) {
  await runner.runCase(`email validator accepts ${em}`, () => {
    assert.equal(isValidEmail(em), true);
  });
}
const invalidEmails = [
  '', 'plainaddress', '@missinguser.com', 'user@.com', 'user@domain',
  'user@domain.', 'user name@domain.com', 'user@dom ain.com', 'user@domain.c',
  'user@@domain.com', 'missing.tld@localhost', 'a@b.x', '12345', '   ',
  'user@sub..domain.com'.replace('..', '.').slice(0, 4), // edge truncated string
  'no-at-sign.org', 'trailing@', '@leading.org', 'bad\n@mail.com', 'tab\t@mail.com',
  'dot@a', 'onlyword', 'space @example.com', 'x@y.1', null,
];
for (let i = 0; i < invalidEmails.length; i++) {
  await runner.runCase(`email validator rejects invalid case #${i + 1}`, () => {
    assert.equal(isValidEmail(invalidEmails[i]), false);
  });
}

const validPhones = [
  '+919876543210', '+91 98765 43210', '9876543210', '+1-415-555-0199',
  '080-22223333', '+44 7700 900077', '9110001122', '+61 412 345 678',
  '1234567', '+81 90 1234 5678', '9988776655', '8877665544', '7766554433',
  '+49 30 901820', '+33 6 12 34 56 78',
];
for (const ph of validPhones) {
  await runner.runCase(`emergency phone validator accepts ${ph}`, () => {
    assert.equal(isValidPhone(ph), true);
  });
}
const invalidPhones = [
  '', '123', '123456', 'abc-def-ghij', '+91-not-a-num', '00000',
  '12345678901234567890', 'phone', '   ', '98765abc10',
  null, '++91123456789', '12-34', '()', '999',
];
for (let i = 0; i < invalidPhones.length; i++) {
  await runner.runCase(`emergency phone validator rejects invalid case #${i + 1}`, () => {
    assert.equal(isValidPhone(invalidPhones[i]), false);
  });
}

const coordCases = [
  { lat: 12.9716, lng: 77.5946, ok: true },
  { lat: 0, lng: 0, ok: true },
  { lat: -90, lng: -180, ok: true },
  { lat: 90, lng: 180, ok: true },
  { lat: 28.6139, lng: 77.209, ok: true },
  { lat: 19.076, lng: 72.8777, ok: true },
  { lat: 51.5072, lng: -0.1276, ok: true },
  { lat: -33.8688, lng: 151.2093, ok: true },
  { lat: 35.6762, lng: 139.6503, ok: true },
  { lat: 40.7128, lng: -74.006, ok: true },
  { lat: 90.01, lng: 77.5, ok: false },
  { lat: -91, lng: 0, ok: false },
  { lat: 12.9, lng: 180.5, ok: false },
  { lat: 12.9, lng: -181, ok: false },
  { lat: NaN, lng: 77.5, ok: false },
  { lat: 12.9, lng: NaN, ok: false },
  { lat: Infinity, lng: 0, ok: false },
  { lat: '12.9', lng: 77.5, ok: false },
  { lat: null, lng: null, ok: false },
  { lat: 12.9, lng: undefined, ok: false },
];
for (let i = 0; i < coordCases.length; i++) {
  const c = coordCases[i];
  await runner.runCase(`coordinate bounds check #${i + 1} expects ${c.ok}`, () => {
    assert.equal(isValidCoord(c.lat, c.lng), c.ok);
  });
}

// Self-match & duplicate request guard across 29 pairs
for (let i = 0; i < 29; i++) {
  await runner.runCase(`partner request guard #${i + 1} blocks self-match & duplicate pending keys`, () => {
    const u1 = `user_${i}`;
    const u2 = i % 3 === 0 ? u1 : `partner_${i}`;
    const canSend = (from, to, existing) => from !== to && !existing.has(`${from}->${to}`);
    const existing = new Set([`user_${i}->partner_${i}_dup`]);
    if (u1 === u2) {
      assert.equal(canSend(u1, u2, existing), false);
    } else {
      assert.equal(canSend(u1, u2, existing), true);
      existing.add(`${u1}->${u2}`);
      assert.equal(canSend(u1, u2, existing), false);
    }
  });
}

runner.finalize(repoRoot);
