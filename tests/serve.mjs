// Tiny static server for local testing of site/ (no dependencies).
// Usage: node tests/serve.mjs [port] [--local-urls]
//   --local-urls  rewrites the production SITE_URL in HTML/XML/TXT responses to
//                 this server's address, so Lighthouse's canonical check passes locally.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../site', import.meta.url)));
const SITE_URL = 'https://akshaya-home-solutions.pages.dev';
const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) || 8080);
const localUrls = args.includes('--local-urls');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};
const TEXT = new Set(['.html', '.css', '.js', '.svg', '.txt', '.xml', '.webmanifest', '.json']);

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT + sep) || path.includes('_headers')) throw new Error('forbidden');
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    const ext = extname(file);
    let body = await readFile(file);
    if (localUrls && ['.html', '.xml', '.txt'].includes(ext)) {
      body = Buffer.from(body.toString('utf8').replaceAll(SITE_URL, `http://localhost:${port}`));
    }
    const headers = {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': path.startsWith('/fonts/') || ['.png', '.svg', '.webp'].includes(ext) ? 'public, max-age=31536000, immutable' : 'no-cache',
    };
    if (TEXT.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      body = gzipSync(body, { level: 9 });
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
    }
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}).listen(port, () => console.log(`Serving site/ at http://localhost:${port}/${localUrls ? ' (SITE_URL rewritten to localhost)' : ''}`));
