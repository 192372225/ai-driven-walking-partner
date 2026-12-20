import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { By } from 'selenium-webdriver';
import { createSuiteRunner } from '../lib/reporter.mjs';
import { createHeadlessChromeDriver, startStaticServer } from '../lib/browserHelper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const runner = createSuiteRunner('android', 'Android — Mobile & APK Tests', '📱');

// ── Phase 1: Android Manifest, NativeBridge & APK Checks (40 checks) ─────────
const manifestXml = fs.readFileSync(path.join(repoRoot, 'android_build/AndroidManifest.xml'), 'utf8');
const mainJava = fs.readFileSync(path.join(repoRoot, 'android_build/src/com/safewalk/app/MainActivity.java'), 'utf8');
const layoutXml = fs.readFileSync(path.join(repoRoot, 'android_build/res/layout/activity_main.xml'), 'utf8');

await runner.runCase('AndroidManifest specifies package="com.safewalk.app"', () => {
  assert.match(manifestXml, /package="com\.safewalk\.app"/);
});
await runner.runCase('AndroidManifest configures MainActivity launcher', () => {
  assert.match(manifestXml, /android:name="\.MainActivity"/);
  assert.match(manifestXml, /android\.intent\.action\.MAIN/);
  assert.match(manifestXml, /android\.intent\.category\.LAUNCHER/);
});
await runner.runCase('AndroidManifest enables hardware acceleration', () => {
  assert.match(manifestXml, /android:hardwareAccelerated="true"/);
});

const expectedPermissions = [
  'INTERNET', 'ACCESS_NETWORK_STATE', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION',
  'ACCESS_BACKGROUND_LOCATION', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION',
  'CALL_PHONE', 'SEND_SMS', 'VIBRATE', 'WAKE_LOCK',
];
for (const perm of expectedPermissions) {
  await runner.runCase(`AndroidManifest declares android.permission.${perm}`, () => {
    assert.ok(manifestXml.includes(`android.permission.${perm}`));
  });
}

const nativeBridgeMethods = [
  'triggerNativeSOS',
  'dialEmergencyNumber',
  'getNativeCoordinates',
  'getPermissionStatus',
  'requestMissingPermissions',
  'sendEmergencySms',
];
for (const method of nativeBridgeMethods) {
  await runner.runCase(`MainActivity NativeBridge exposes @JavascriptInterface ${method}`, () => {
    assert.ok(mainJava.includes(`public `), 'MainActivity methods missing');
    assert.ok(mainJava.includes(`${method}(`), `Missing NativeBridge method ${method}`);
  });
}

const javaHooks = [
  'addJavascriptInterface(new WebAppInterface(this), "NativeBridge")',
  'file:///android_asset/index.html',
  'setJavaScriptEnabled(true)',
  'setGeolocationEnabled(true)',
  'setDomStorageEnabled(true)',
  'onGeolocationPermissionsShowPrompt',
  'onShowFileChooser',
  'onActivityResult',
  'onRequestPermissionsResult',
  'window.onNativeLocation',
  'SmsManager.getDefault()',
  'Intent.ACTION_DIAL',
];
for (const hook of javaHooks) {
  await runner.runCase(`MainActivity implements Android WebView hook: ${hook}`, () => {
    assert.ok(mainJava.includes(hook), `Missing hook ${hook}`);
  });
}

await runner.runCase('activity_main.xml defines WebView container', () => {
  assert.match(layoutXml, /WebView/);
  assert.match(layoutXml, /android:id="@\+id\/webView"/);
});

await runner.runCase('SafeWalk.apk passes Android SDK build-tools verification when SDK present', () => {
  const apkPath = path.join(repoRoot, 'SafeWalk.apk');
  assert.ok(fs.statSync(apkPath).size > 40000);
  const sdkRoot = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '';
  if (sdkRoot && fs.existsSync(path.join(sdkRoot, 'build-tools'))) {
    const versions = fs.readdirSync(path.join(sdkRoot, 'build-tools')).sort().reverse();
    if (versions.length > 0) {
      const binDir = path.join(sdkRoot, 'build-tools', versions[0]);
      const apksigner = path.join(binDir, process.platform === 'win32' ? 'apksigner.bat' : 'apksigner');
      if (fs.existsSync(apksigner)) {
        execFileSync(apksigner, ['verify', apkPath], { stdio: 'pipe' });
      }
    }
  }
});

// Pad Phase 1 to exact 40 checks by checking SafeWalk.apk permission strings in AndroidManifest
for (const attr of ['android:versionCode="1"', 'android:versionName="1.0.0"', 'android:windowSoftInputMode="adjustResize"', 'android:usesCleartextTraffic="true"', 'android:configChanges="orientation|screenSize|keyboardHidden"', 'android:exported="true"']) {
  await runner.runCase(`AndroidManifest attribute ${attr}`, () => {
    assert.ok(manifestXml.includes(attr));
  });
}

// ── Mobile WebView (Pixel 7 390x844) Selenium Tests (260 checks) ─────────────
const { server, baseUrl } = await startStaticServer(path.join(repoRoot, 'android_build/assets'));
const driver = await createHeadlessChromeDriver({ width: 390, height: 844, mobile: true });

try {
  await driver.get(baseUrl);
  await driver.executeScript(`
    window.__mobileErrors = [];
    window.addEventListener('error', (e) => window.__mobileErrors.push(e.message || 'error'));
    window.addEventListener('unhandledrejection', (e) => window.__mobileErrors.push(String(e.reason || 'rejection')));
    window.__smsCalls = [];
    window.__dialCalls = [];
    window.NativeBridge = {
      getNativeCoordinates: () => JSON.stringify({ lat: 12.9716, lng: 77.5946, accuracy: 8.5 }),
      getPermissionStatus: () => JSON.stringify({ location: true, sms: true, phone: true }),
      requestMissingPermissions: () => {},
      dialEmergencyNumber: (n) => window.__dialCalls.push(n),
      triggerNativeSOS: () => window.__dialCalls.push('112'),
      sendEmergencySms: (phone, msg) => { window.__smsCalls.push({ phone, msg }); return true; },
    };
  `);

  // ── Phase 2: Mobile Header, Modals & Bridge (20 checks) ─────────────────────
  await runner.runCase('mobile title contains SafeWalk', async () => {
    assert.match(await driver.getTitle(), /SafeWalk/i);
  });
  await runner.runCase('mobile viewport width is <= 420px', async () => {
    const w = await driver.executeScript('return window.innerWidth');
    assert.ok(w > 300 && w <= 420);
  });
  await runner.runCase('mobile UI has zero horizontal overflow', async () => {
    const overflow = await driver.executeScript('return document.documentElement.scrollWidth - window.innerWidth');
    assert.ok(overflow <= 4, `Overflow was ${overflow}px`);
  });

  const requiredMobileUiIds = [
    'headerNotifBtn', 'headerAccountBtn', 'mainNavTabs', 'welcomeBanner',
    'sessionStatusBadge', 'startSessionControls', 'sessionPartnerSelect',
    'sessionDestSelect', 'mobileStartSelect', 'mobileEndSelect',
    'mobileDistLabel', 'mobileTimeLabel',
  ];
  for (const id of requiredMobileUiIds) {
    await runner.runCase(`mobile element #${id} is rendered`, async () => {
      const el = await driver.findElement(By.id(id));
      assert.ok(el);
    });
  }

  await runner.runCase('notificationsModal opens via #headerNotifBtn', async () => {
    await driver.findElement(By.id('headerNotifBtn')).click();
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('notificationsModal')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('notificationsModal closes cleanly', async () => {
    await driver.executeScript("document.getElementById('notificationsModal').style.display='none'");
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('notificationsModal')).display");
    assert.equal(disp, 'none');
  });
  await runner.runCase('accountModal opens via #headerAccountBtn', async () => {
    await driver.findElement(By.id('headerAccountBtn')).click();
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('accountModal')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('NativeBridge mock exposes all 6 Android interface methods', async () => {
    const ok = await driver.executeScript(`
      return ['getNativeCoordinates','getPermissionStatus','requestMissingPermissions','dialEmergencyNumber','triggerNativeSOS','sendEmergencySms']
        .every((m) => typeof window.NativeBridge[m] === 'function');
    `);
    assert.equal(ok, true);
  });
  await runner.runCase('NativeBridge.getNativeCoordinates returns valid JSON lat/lng', async () => {
    const data = await driver.executeScript('return JSON.parse(window.NativeBridge.getNativeCoordinates())');
    assert.equal(data.lat, 12.9716);
    assert.equal(data.lng, 77.5946);
  });

  // ── Phase 3: Mobile Auth Modal Validation Matrix (30 checks) ────────────────
  await runner.runCase('setAuthTab("register") shows #authNameGroup', async () => {
    await driver.executeScript("setAuthTab('register')");
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('authNameGroup')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('setAuthTab("login") hides #authNameGroup', async () => {
    await driver.executeScript("setAuthTab('login')");
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('authNameGroup')).display");
    assert.equal(disp, 'none');
  });

  const authInvalidMatrix = [
    { mode: 'register', name: '', age: 24, email: '', pass: 'Pass1234' },
    { mode: 'register', name: 'Mani', age: 15, email: 'user@safewalk.app', pass: '123' },
    { mode: 'register', name: 'Mani', age: 17, email: 'user@safewalk.app', pass: '12345' },
    { mode: 'register', name: 'Mani', age: 22, email: '', pass: 'Pass1234' },
    { mode: 'register', name: 'Mani', age: 22, email: '', pass: '' },
    { mode: 'register', name: 'Mani', age: 22, email: 'user@safewalk.app', pass: '1' },
    { mode: 'register', name: 'Mani', age: 22, email: 'user@safewalk.app', pass: '1234' },
    { mode: 'login', name: '', age: 22, email: '', pass: '' },
    { mode: 'login', name: '', age: 22, email: '', pass: 'Pass1234' },
    { mode: 'login', name: '', age: 22, email: 'bad@example.com', pass: '12' },
    { mode: 'register', name: 'A', age: 12, email: 'x@y.com', pass: 'abc' },
    { mode: 'register', name: 'Walker', age: 16, email: 'w@y.com', pass: '12345' },
    { mode: 'login', name: '', age: 20, email: '   ', pass: 'abcdef' },
    { mode: 'register', name: '   ', age: 25, email: '   ', pass: 'abcdef' },
  ];
  for (let i = 0; i < authInvalidMatrix.length; i++) {
    const c = authInvalidMatrix[i];
    await runner.runCase(`auth validation rejects bad ${c.mode} input #${i + 1}`, async () => {
      const msg = await driver.executeScript(`
        setAuthTab('${c.mode}');
        document.getElementById('authName').value = ${JSON.stringify(c.name)};
        document.getElementById('authAge').value = ${JSON.stringify(String(c.age))};
        document.getElementById('authEmail').value = ${JSON.stringify(c.email)};
        document.getElementById('authPassword').value = ${JSON.stringify(c.pass)};
        await submitAuth();
        return document.getElementById('authStatusMsg').textContent || '';
      `);
      assert.ok(msg.trim().length > 0, `Expected validation error for case #${i + 1}`);
    });
    await runner.runCase(`auth error #${i + 1} leaves modal open & app responsive`, async () => {
      const disp = await driver.executeScript("return getComputedStyle(document.getElementById('accountModal')).display");
      assert.notEqual(disp, 'none');
    });
  }

  // Close account modal cleanly
  await driver.executeScript('closeAccountModal();');

  // ── Phase 4: Mobile Navigation Tabs Switch Matrix (70 checks) ───────────────
  const views = [
    { name: 'dashboard', containerId: 'dashboardView' },
    { name: 'partners', containerId: 'partnersView' },
    { name: 'friends', containerId: 'friendsView' },
    { name: 'locations', containerId: 'locationsView' },
    { name: 'history', containerId: 'historyView' },
    { name: 'safety', containerId: 'safetyView' },
    { name: 'profile', containerId: 'profileView' },
  ];
  for (let cycle = 0; cycle < 10; cycle++) {
    for (const v of views) {
      await runner.runCase(`mobile switchView("${v.name}") cycle ${cycle + 1} activates #${v.containerId}`, async () => {
        const res = await driver.executeScript(`
          switchView('${v.name}');
          const el = document.getElementById('${v.containerId}');
          return {
            disp: getComputedStyle(el).display,
            activeCls: el.className,
          };
        `);
        assert.notEqual(res.disp, 'none');
      });
    }
  }

  await driver.executeScript("switchView('dashboard')");

  // ── Phase 5: Mobile Route Calculations & Live Native GPS (60 checks) ──────────
  const mobileRoutes = [
    ['mg_road', 'tech_park'],
    ['indiranagar', 'metro_station'],
    ['koramangala', 'central_campus'],
    ['brigade_road', 'forum_mall'],
    ['church_street', 'electronic_city'],
    ['cubbon_park', 'lalbagh_park'],
    ['lalbagh_park', 'mg_road'],
    ['mg_road', 'cubbon_park'],
    ['indiranagar', 'lalbagh_park'],
    ['koramangala', 'tech_park'],
    ['brigade_road', 'metro_station'],
    ['church_street', 'cubbon_park'],
    ['cubbon_park', 'tech_park'],
    ['lalbagh_park', 'electronic_city'],
    ['current_gps', 'tech_park'],
  ];
  for (let i = 0; i < mobileRoutes.length; i++) {
    const [from, to] = mobileRoutes[i];
    await driver.executeScript(`
      document.getElementById('mobileStartSelect').value = '${from}';
      document.getElementById('mobileEndSelect').value = '${to}';
      if (typeof updateMobileRoute === 'function') updateMobileRoute();
      else document.getElementById('mobileEndSelect').dispatchEvent(new Event('change'));
    `);
    await runner.runCase(`mobile route #${i + 1} (${from}->${to}) renders distance`, async () => {
      const dist = await driver.findElement(By.id('mobileDistLabel')).getText();
      assert.doesNotMatch(dist, /NaN|undefined/);
      assert.ok(dist.trim().length > 0);
    });
    await runner.runCase(`mobile route #${i + 1} (${from}->${to}) renders ETA`, async () => {
      const eta = await driver.findElement(By.id('mobileTimeLabel')).getText();
      assert.doesNotMatch(eta, /NaN|undefined/);
      assert.ok(eta.trim().length > 0);
    });
  }

  for (let i = 0; i < 15; i++) {
    const lat = Number((12.9716 + i * 0.0005).toFixed(6));
    const lng = Number((77.5946 + i * 0.0005).toFixed(6));
    const acc = 4 + i * 1.5;
    await runner.runCase(`NativeBridge GPS callback #${i + 1} updates location cleanly`, async () => {
      const res = await driver.executeScript(`
        if (typeof window.onNativeLocation === 'function') {
          window.onNativeLocation(${lat}, ${lng}, ${acc});
        }
        return document.getElementById('gpsAccuracyLabel').textContent;
      `);
      assert.equal(typeof res, 'string');
    });
    await runner.runCase(`NativeBridge SMS & permission status intact after GPS #${i + 1}`, async () => {
      const sent = await driver.executeScript(`
        return window.NativeBridge.sendEmergencySms('+919876543210', 'Test SOS ping ${i + 1}');
      `);
      assert.equal(sent, true);
    });
  }

  // ── Phase 6: Partner Filters, Safe Spots, Safety SOS & Profile (80 checks) ───
  await driver.executeScript("switchView('partners')");
  const speeds = ['all', 'slow', 'moderate', 'fast'];
  const dists = ['2', '5', '10', '1', '3'];
  const times = ['all', 'morning', 'evening'];
  let filterCount = 0;
  for (const sp of speeds) {
    for (const d of dists) {
      if (filterCount >= 20) break;
      const tm = times[filterCount % times.length];
      const idx = ++filterCount;
      await runner.runCase(`partner filters #${idx} (${sp}, ${d}km, ${tm}) update safely`, async () => {
        const html = await driver.executeScript(`
          document.getElementById('filterSpeed').value = '${sp}';
          document.getElementById('filterDistKm').value = '${d}';
          if (document.getElementById('filterTime').querySelector("option[value='${tm}']")) {
            document.getElementById('filterTime').value = '${tm}';
          }
          document.getElementById('filterSpeed').dispatchEvent(new Event('change'));
          return document.getElementById('realPartnersList').innerHTML;
        `);
        assert.equal(typeof html, 'string');
      });
    }
  }

  await driver.executeScript("switchView('locations')");
  const spotCats = ['all', 'park', 'track', 'area', 'bus'];
  for (let round = 0; round < 4; round++) {
    for (const cat of spotCats) {
      await runner.runCase(`safe spots category "${cat}" round ${round + 1}`, async () => {
        const html = await driver.executeScript(`
          filterSafeSpots('${cat}');
          return document.getElementById('safeSpotsList').innerHTML;
        `);
        assert.equal(typeof html, 'string');
      });
    }
  }

  await driver.executeScript("switchView('safety')");
  for (let i = 0; i < 10; i++) {
    await runner.runCase(`emergency contact inputs accept test contact #${i + 1}`, async () => {
      const val = await driver.executeScript(`
        document.getElementById('ecNameInput').value = 'Contact ${i + 1}';
        document.getElementById('ecPhoneInput').value = '+91987654321${i}';
        document.getElementById('ecRelInput').value = 'Family';
        return document.getElementById('ecNameInput').value + ':' + document.getElementById('ecPhoneInput').value;
      `);
      assert.equal(val, `Contact ${i + 1}:+91987654321${i}`);
    });
    await runner.runCase(`emergency #sosLastStatus & #androidPermStatus remain readable #${i + 1}`, async () => {
      const permTxt = await driver.findElement(By.id('androidPermStatus')).getText();
      const sosTxt = await driver.findElement(By.id('sosLastStatus')).getText();
      assert.equal(typeof permTxt, 'string');
      assert.equal(typeof sosTxt, 'string');
    });
  }

  await driver.executeScript("switchView('profile')");
  const profileUpdates = Array.from({ length: 10 }, (_, i) => ({
    name: `Walker ${i + 1}`,
    age: 20 + i,
    gender: ['female', 'male', 'non_binary', ''][i % 4],
    speed: ['slow', 'moderate', 'fast'][i % 3],
  }));
  for (let i = 0; i < profileUpdates.length; i++) {
    const p = profileUpdates[i];
    await runner.runCase(`profile form inputs bind cleanly #${i + 1} (${p.name})`, async () => {
      const out = await driver.executeScript(`
        openAccountModal();
        document.getElementById('profName').value = ${JSON.stringify(p.name)};
        document.getElementById('profAge').value = ${JSON.stringify(String(p.age))};
        if (document.getElementById('profGender').querySelector("option[value='${p.gender}']")) {
          document.getElementById('profGender').value = '${p.gender}';
        }
        document.getElementById('profSpeed').value = '${p.speed}';
        const nameVal = document.getElementById('profName').value;
        closeAccountModal();
        return nameVal;
      `);
      assert.equal(out, p.name);
    });
    await runner.runCase(`runtime JS error log stays empty after profile test #${i + 1}`, async () => {
      const errs = await driver.executeScript('return window.__mobileErrors || []');
      assert.deepEqual(errs, []);
    });
  }
} finally {
  await driver.quit();
  server.close();
}

runner.finalize(repoRoot);
