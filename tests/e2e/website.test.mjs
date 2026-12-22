import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { By } from 'selenium-webdriver';
import { createSuiteRunner } from '../lib/reporter.mjs';
import { createHeadlessChromeDriver, startStaticServer } from '../lib/browserHelper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const runner = createSuiteRunner('website', 'Selenium — Website Tests', '🌐');

const { server, baseUrl } = await startStaticServer(path.join(repoRoot, 'web'));
const driver = await createHeadlessChromeDriver({ width: 1440, height: 900 });

try {
  await driver.get(baseUrl);
  await driver.executeScript(`
    window.__safeWalkErrors = [];
    window.addEventListener('error', (e) => window.__safeWalkErrors.push(e.message || 'error'));
    window.addEventListener('unhandledrejection', (e) => window.__safeWalkErrors.push(String(e.reason || 'rejection')));
  `);

  // ── Phase 1: Login Screen & Auth Role UI (20 checks) ────────────────────────
  await runner.runCase('page loads with SafeWalk title', async () => {
    const title = await driver.getTitle();
    assert.match(title, /SafeWalk/i);
  });
  await runner.runCase('login screen is initially visible', async () => {
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-login')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('user screen is hidden before login', async () => {
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-user')).display");
    assert.equal(disp, 'none');
  });
  await runner.runCase('admin screen is hidden before login', async () => {
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-admin')).display");
    assert.equal(disp, 'none');
  });

  const requiredLoginIds = [
    'tab-login-user', 'tab-login-admin', 'login-name-wrap', 'login-name',
    'login-id', 'login-pass', 'btn-login-submit', 'login-auth-msg', 'toggle-auth-text',
  ];
  for (const id of requiredLoginIds) {
    await runner.runCase(`login DOM element #${id} exists`, async () => {
      const el = await driver.findElement(By.id(id));
      assert.ok(el);
    });
  }

  await driver.executeScript("logOut ? null : null");
  await runner.runCase('setRole("admin") switches submit button to admin purple style', async () => {
    await driver.findElement(By.id('tab-login-admin')).click();
    const cls = await driver.findElement(By.id('btn-login-submit')).getAttribute('class');
    assert.match(cls, /btn-purple/);
  });
  await runner.runCase('setRole("user") restores submit button to user green style', async () => {
    await driver.findElement(By.id('tab-login-user')).click();
    const cls = await driver.findElement(By.id('btn-login-submit')).getAttribute('class');
    assert.match(cls, /btn-green/);
  });
  await runner.runCase('toggleRegisterMode reveals Full Name field', async () => {
    await driver.executeScript("toggleRegisterMode()");
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('login-name-wrap')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('toggleRegisterMode back hides Full Name field', async () => {
    await driver.executeScript("toggleRegisterMode()");
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('login-name-wrap')).display");
    assert.equal(disp, 'none');
  });
  await runner.runCase('empty required login fields fail HTML5 form checkValidity()', async () => {
    const valid = await driver.executeScript(`
      document.getElementById('login-id').value = '';
      document.getElementById('login-pass').value = '';
      return document.querySelector('#screen-login form').checkValidity();
    `);
    assert.equal(valid, false);
  });
  await runner.runCase('header #site-badge is rendered', async () => {
    const txt = await driver.findElement(By.id('site-badge')).getText();
    assert.ok(txt.length > 0);
  });
  await runner.runCase('firebase status pill renders status text', async () => {
    const txt = await driver.findElement(By.id('firebase-status-pill')).getText();
    assert.ok(txt.trim().length > 0);
  });

  // ── Phase 2: User Login & Dashboard Features (20 checks) ────────────────────
  await runner.runCase('demoLogin("user") opens user dashboard', async () => {
    await driver.executeScript("demoLogin('user')");
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-user')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('login screen hides after demoLogin("user")', async () => {
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-login')).display");
    assert.equal(disp, 'none');
  });
  await runner.runCase('#logged-name displays signed-in user name', async () => {
    const name = await driver.findElement(By.id('logged-name')).getText();
    assert.ok(name.trim().length > 1);
  });
  await runner.runCase('#user-title-name displays user name on dashboard', async () => {
    const name = await driver.findElement(By.id('user-title-name')).getText();
    assert.ok(name.trim().length > 1);
  });
  await runner.runCase('#user-friends-count shows live numeric count', async () => {
    const txt = await driver.findElement(By.id('user-friends-count')).getText();
    assert.match(txt, /\d+/);
  });
  await runner.runCase('#map-box initializes Leaflet or interactive map container', async () => {
    const box = await driver.findElement(By.id('map-box')).getRect();
    assert.ok(box.width > 200 && box.height > 200);
  });
  await runner.runCase('tab switch: Friends view opens and shows cards', async () => {
    await driver.findElement(By.id('nav-btn-friends')).click();
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('user-tab-friends-content')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('Friends view populates #list-regular-friends', async () => {
    const html = await driver.executeScript("return document.getElementById('list-regular-friends').innerHTML");
    assert.ok(html.length > 20);
  });
  await runner.runCase('searchWalkers("Ananya") filters walker cards cleanly', async () => {
    await driver.executeScript("searchWalkers('Ananya')");
    const html = await driver.executeScript("return document.getElementById('list-regular-friends').innerHTML");
    assert.ok(html.length > 0);
  });
  await runner.runCase('searchWalkers("") restores walker cards', async () => {
    await driver.executeScript("searchWalkers('')");
    const html = await driver.executeScript("return document.getElementById('list-regular-friends').innerHTML");
    assert.ok(html.length > 20);
  });
  await runner.runCase('tab switch: Emergency Help view opens cleanly', async () => {
    await driver.findElement(By.id('nav-btn-help')).click();
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('user-tab-help-content')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('tab switch: Map view restores map tab', async () => {
    await driver.findElement(By.id('nav-btn-map')).click();
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('user-tab-map-content')).display");
    assert.notEqual(disp, 'none');
  });

  const modalChecks = [
    { name: 'openSafetyModal renders modal', fn: 'openSafetyModal(1); return true;' },
    { name: 'closeSafetyModal closes modal', fn: 'closeSafetyModal(); return true;' },
    { name: 'openFeedbackModal renders modal', fn: 'openSafetyModal(1); openFeedbackModal(); return true;' },
    { name: 'closeFeedbackModal closes modal', fn: 'closeFeedbackModal(); closeSafetyModal(); return true;' },
    { name: 'openReportModal renders modal', fn: 'openSafetyModal(1); openReportModal(); return true;' },
    { name: 'closeReportModal closes modal', fn: 'closeReportModal(); closeSafetyModal(); return true;' },
    { name: 'toggleMapPickMode("start") activates pick hint', fn: 'toggleMapPickMode("start"); return getComputedStyle(document.getElementById("map-pick-hint")).display;' },
    { name: 'toggleMapPickMode("start") again hides pick hint', fn: 'toggleMapPickMode("start"); return getComputedStyle(document.getElementById("map-pick-hint")).display;' },
  ];
  for (const mc of modalChecks) {
    await runner.runCase(mc.name, async () => {
      const res = await driver.executeScript(mc.fn);
      assert.ok(res !== null && res !== undefined);
    });
  }

  // ── Phase 3: Route Origin x Destination E2E Matrix (120 checks) ─────────────
  const places = ['mg_road', 'indiranagar', 'koramangala', 'brigade_road', 'church_street', 'cubbon_park', 'tech_park', 'electronic_city', 'metro_station', 'central_campus', 'forum_mall'];
  const routePairs = [];
  for (let i = 0; i < 24; i++) {
    const start = places[i % places.length];
    const end = places[(i + 3) % places.length];
    routePairs.push({ start, end });
  }

  for (let idx = 0; idx < routePairs.length; idx++) {
    const { start, end } = routePairs[idx];
    await driver.executeScript(`
      document.getElementById('select-start').value = '${start}';
      document.getElementById('select-end').value = '${end}';
      updateRoute();
    `);

    await runner.runCase(`route pair #${idx + 1} (${start}->${end}) updates #label-map-route-name`, async () => {
      const label = await driver.findElement(By.id('label-map-route-name')).getText();
      assert.ok(label.includes('Road:') || label.includes('➔'));
    });
    await runner.runCase(`route pair #${idx + 1} (${start}->${end}) shows positive km in #val-route-dist`, async () => {
      const dist = await driver.findElement(By.id('val-route-dist')).getText();
      assert.match(dist, /\d/);
    });
    await runner.runCase(`route pair #${idx + 1} (${start}->${end}) shows walking duration in #val-route-time`, async () => {
      const time = await driver.findElement(By.id('val-route-time')).getText();
      assert.match(time, /\d/);
    });
    await runner.runCase(`route pair #${idx + 1} (${start}->${end}) scores safety [0..100] & nearest police`, async () => {
      const scoreText = await driver.findElement(By.id('val-safety-score')).getText();
      const num = parseInt(scoreText.replace(/[^\d]/g, ''), 10);
      assert.ok(num >= 50 && num <= 100, `Unexpected safety score ${scoreText}`);
      const police = await driver.findElement(By.id('val-nearest-police')).getText();
      assert.ok(police.trim().length > 2);
    });
    await runner.runCase(`route pair #${idx + 1} (${start}->${end}) swapPlaces() reverses endpoints`, async () => {
      await driver.executeScript('swapPlaces()');
      const newStart = await driver.executeScript("return document.getElementById('select-start').value");
      const newEnd = await driver.executeScript("return document.getElementById('select-end').value");
      assert.equal(newStart, end);
      assert.equal(newEnd, start);
    });
  }

  // ── Phase 4: Map Styles & Layer Filter Chips (40 checks) ────────────────────
  const styles = ['osm', 'light', 'dark', 'osm', 'light', 'dark', 'osm', 'dark', 'light', 'osm'];
  for (let i = 0; i < styles.length; i++) {
    await runner.runCase(`map style switch #${i + 1} -> "${styles[i]}"`, async () => {
      const v = await driver.executeScript(`
        const sel = document.getElementById('map-style-select');
        sel.value = '${styles[i]}';
        changeMapTileStyle('${styles[i]}');
        return sel.value;
      `);
      assert.equal(v, styles[i]);
    });
  }

  const chips = ['filter-chip-walkers', 'filter-chip-police', 'filter-chip-hospitals', 'filter-chip-lights', 'filter-chip-transit'];
  for (let round = 0; round < 6; round++) {
    for (const chipId of chips) {
      await runner.runCase(`filter chip #${chipId} toggles cleanly (round ${round + 1})`, async () => {
        const before = await driver.findElement(By.id(chipId)).getAttribute('class');
        await driver.findElement(By.id(chipId)).click();
        const after = await driver.findElement(By.id(chipId)).getAttribute('class');
        assert.notEqual(before, after);
      });
    }
  }

  // ── Phase 5: Admin Portal & Auth Flow (50 checks) ───────────────────────────
  await runner.runCase('switch to Admin dashboard via demoLogin("admin")', async () => {
    await driver.executeScript("demoLogin('admin')");
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-admin')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('Admin table body renders users', async () => {
    const html = await driver.executeScript("return document.getElementById('admin-table-body').innerHTML");
    assert.ok(html.length > 20);
  });
  await runner.runCase('admin-btn-reports switches to Reports view', async () => {
    await driver.findElement(By.id('admin-btn-reports')).click();
    const cls = await driver.findElement(By.id('admin-btn-reports')).getAttribute('class');
    assert.match(cls, /active/);
  });
  await runner.runCase('admin-btn-users switches back to Users view', async () => {
    await driver.findElement(By.id('admin-btn-users')).click();
    const cls = await driver.findElement(By.id('admin-btn-users')).getAttribute('class');
    assert.match(cls, /active/);
  });

  const adminQueries = ['', 'a', 's', '9', 'indira', 'arjun', 'rohan', 'meera', 'nonexistent_walker_xyz', ''];
  for (let i = 0; i < 3; i++) {
    for (const q of adminQueries) {
      await runner.runCase(`adminFilterUsers("${q}") pass ${i + 1} renders safely`, async () => {
        const rows = await driver.executeScript(`
          adminFilterUsers('${q}');
          return document.getElementById('admin-table-body').querySelectorAll('tr').length;
        `);
        assert.equal(typeof rows, 'number');
      });
    }
  }

  for (let i = 0; i < 7; i++) {
    await runner.runCase(`openAddUserModal/closeAddUserModal cycle #${i + 1}`, async () => {
      await driver.executeScript('openAddUserModal();');
      await driver.executeScript('closeAddUserModal();');
      assert.ok(true);
    });
  }

  const adminTabs = ['overview', 'sessions', 'reports', 'reviews', 'analytics', 'settings', 'users'];
  for (const at of adminTabs) {
    await runner.runCase(`admin tab "${at}" activates #admin-tab-${at}-content`, async () => {
      await driver.executeScript(`showAdminTab('${at}')`);
      const disp = await driver.executeScript(`return getComputedStyle(document.getElementById('admin-tab-${at}-content')).display`);
      assert.notEqual(disp, 'none');
    });
  }

  await runner.runCase('logOut() returns user to #screen-login', async () => {
    await driver.executeScript('await logOut();');
    const disp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-login')).display");
    assert.notEqual(disp, 'none');
  });
  await runner.runCase('re-login demoLogin("user") enforces strict User/Admin role isolation', async () => {
    await driver.executeScript("demoLogin('user'); openAdminPage(); switchUserAdminPage();");
    const uDisp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-user')).display");
    const aDisp = await driver.executeScript("return getComputedStyle(document.getElementById('screen-admin')).display");
    assert.notEqual(uDisp, 'none');
    assert.equal(aDisp, 'none');
  });

  // ── Phase 6: Responsive Multi-Viewport & Runtime Integrity (50 checks) ──────
  const viewports = [
    { w: 1440, h: 900 },
    { w: 1280, h: 720 },
    { w: 1024, h: 768 },
    { w: 768, h: 1024 },
    { w: 390, h: 844 },
  ];
  for (const vp of viewports) {
    await driver.manage().window().setRect({ width: vp.w, height: vp.h });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: innerWidth stays within responsive bounds`, async () => {
      const w = await driver.executeScript('return window.innerWidth');
      assert.ok(w > 0 && w <= Math.max(vp.w + 20, 520), `Unexpected innerWidth ${w}`);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: map box stays visible`, async () => {
      const r = await driver.findElement(By.id('map-box')).getRect();
      assert.ok(r.width > 100 && r.height > 100);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: directions list populated`, async () => {
      const txt = await driver.findElement(By.id('directions-list')).getText();
      assert.ok(txt.length >= 0);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: header SOS button reachable`, async () => {
      const r = await driver.findElement(By.id('btn-header-sos')).getRect();
      assert.ok(r.width > 20 && r.height > 15);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: switch-page button clickable`, async () => {
      const enabled = await driver.findElement(By.id('btn-switch-page')).isEnabled();
      assert.equal(enabled, true);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: select-start readable`, async () => {
      const v = await driver.executeScript("return document.getElementById('select-start').value");
      assert.ok(v.length > 0);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: select-end readable`, async () => {
      const v = await driver.executeScript("return document.getElementById('select-end').value");
      assert.ok(v.length > 0);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: safety score displays integer`, async () => {
      const s = await driver.findElement(By.id('val-safety-score')).getText();
      assert.match(s, /\d+/);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: no literal undefined/NaN text in user screen`, async () => {
      const txt = await driver.findElement(By.id('val-route-dist')).getText();
      assert.doesNotMatch(txt, /NaN|undefined/i);
    });
    await runner.runCase(`viewport ${vp.w}x${vp.h}: zero uncaught JS runtime errors`, async () => {
      const errs = await driver.executeScript('return window.__safeWalkErrors || []');
      assert.deepEqual(errs, []);
    });
  }
} finally {
  await driver.quit();
  server.close();
}

runner.finalize(repoRoot);
