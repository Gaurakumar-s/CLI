/**
 * preview.js
 * ----------
 * Tiny zero-dependency static file server so the user can run
 * `npm run preview` and immediately open the generated site in a
 * browser. Does not rely on any external package.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

require('dotenv').config();
const logger = require('./logger');

const ROOT = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output');
const PORT = Number(process.env.PREVIEW_PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico':  'image/x-icon',
};

function send404(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404 — file not found. Did you run the agent first?');
}

const server = http.createServer((req, res) => {
  // Strip query string, default to index.html
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

  const filePath = path.join(ROOT, urlPath);

  // Path traversal guard
  if (!filePath.startsWith(ROOT)) return send404(res);

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) return send404(res);
    const mime = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  });
});

if (!fs.existsSync(ROOT)) {
  logger.error(`No output directory found at "${ROOT}". Run the agent first (npm start).`);
  process.exit(1);
}

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}/`;
  logger.section('Preview Server');
  logger.success(`Serving "${ROOT}" at ${url}`);
  logger.info('Press Ctrl+C to stop.');

  // Best-effort browser open across Windows / macOS / Linux
  const openCmd =
    process.platform === 'win32' ? `start "" "${url}"` :
    process.platform === 'darwin' ? `open "${url}"` :
    `xdg-open "${url}"`;
  exec(openCmd, () => { /* swallow — non-fatal */ });
});
