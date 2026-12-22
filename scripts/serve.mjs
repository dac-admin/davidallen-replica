import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const HOST = process.env.HOST || '127.0.0.1';
const BASE_PATH = (process.env.BASE_PATH || '').replace(/\/+$/, '');
const PORT = parseInt(process.env.PORT || '4321', 10);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};

function resolveFile(reqUrl) {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(reqUrl, 'http://localhost').pathname);
    if (BASE_PATH && pathname.startsWith(`${BASE_PATH}/`)) pathname = pathname.slice(BASE_PATH.length);
  } catch {
    pathname = '/';
  }
  const cleanRel = pathname.replace(/^\/+|\/+$/g, '');
  const candidates = cleanRel
    ? [
        path.join(DIST_DIR, cleanRel, 'index.html'),
        path.join(DIST_DIR, cleanRel),
      ]
    : [path.join(DIST_DIR, 'index.html')];

  for (const cand of candidates) {
    const resolved = path.resolve(cand);
    if (!resolved.startsWith(DIST_DIR)) continue;
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      return resolved;
    }
  }
  return null;
}

const server = http.createServer((req, res) => {
  const filePath = resolveFile(req.url || '/');
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const body = fs.readFileSync(filePath);

  const headers = {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' ? 'public, max-age=300' : 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };

  if (acceptEnc.includes('gzip') && body.length > 1024) {
    const gz = zlib.gzipSync(body, { level: 6 });
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': gz.length });
    res.end(gz);
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': body.length });
    res.end(body);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`David Allen Replica static server listening at http://${HOST}:${PORT}`);
});
