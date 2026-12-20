import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { Builder } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

export function startStaticServer(absRoot) {
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    const fullPath = path.resolve(absRoot, safeRel);
    if (!fullPath.startsWith(absRoot + path.sep) && fullPath !== absRoot) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404);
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
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

export async function createHeadlessChromeDriver({ width = 1440, height = 900, mobile = false } = {}) {
  const options = new chrome.Options();
  options.addArguments(
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    `--window-size=${width},${height}`
  );
  if (mobile) {
    options.setMobileEmulation({
      deviceMetrics: { width, height, pixelRatio: 3 },
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 SafeWalkWebView/1.0',
    });
  }

  let builder = new Builder().forBrowser('chrome').setChromeOptions(options);

  // Use preinstalled chromedriver in GitHub Actions if provided
  const envDriverDir = process.env.CHROMEWEBDRIVER;
  if (envDriverDir) {
    const exeName = process.platform === 'win32' ? 'chromedriver.exe' : 'chromedriver';
    const candidate = path.join(envDriverDir, exeName);
    if (fs.existsSync(candidate)) {
      builder = builder.setChromeService(new chrome.ServiceBuilder(candidate));
    }
  }

  const driver = await builder.build();
  await driver.manage().setTimeouts({ implicit: 3000, pageLoad: 30000, script: 15000 });
  return driver;
}
