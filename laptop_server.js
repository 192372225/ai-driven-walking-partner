const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startStaticServer(rootDir, port, label) {
  return new Promise((resolve) => {
    const absRoot = path.resolve(__dirname, rootDir);
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const fullPath = path.join(absRoot, safeRel);
      if (!fullPath.startsWith(absRoot)) {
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

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log(`${label} already running at http://127.0.0.1:${port}/`);
        resolve();
      } else {
        console.error(`${label} error:`, err.message);
        resolve();
      }
    });

    server.listen(port, '127.0.0.1', () => {
      console.log(`${label} running at http://127.0.0.1:${port}/`);
      resolve();
    });
  });
}

(async () => {
  await startStaticServer('web', 5500, 'SafeWalk Desktop App');
  await startStaticServer('android_build/assets', 5501, 'SafeWalk Mobile UI');

  const noOpen = process.argv.includes('--no-open');
  console.log('\nSafeWalk servers ready! (Ctrl+C to stop)...');
  if (!noOpen) {
    console.log('Opening SafeWalk in your browser...');
    exec('start "" "http://127.0.0.1:5500/"');
    exec('start "" "http://127.0.0.1:5501/"');
  }
})();
