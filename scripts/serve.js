// Tiny static server for local play.   npm start [-- --port 8000]
// Listens on the LAN so a phone on the same Wi-Fi can open the printed address.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Only the game itself is served, not the rest of the repo.
const PUBLIC = /^\/(index\.html|manifest\.webmanifest|(src|styles|assets)\/[\w./-]+)$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};

export function serve({ port = 0, host = '127.0.0.1' } = {}) {
  const server = http.createServer((req, res) => {
    let url = req.url.split('?')[0];
    if (url === '/') url = '/index.html';
    if (!PUBLIC.test(url) || url.includes('..')) return res.writeHead(404).end('Not found');
    fs.readFile(path.join(root, url), (err, body) => {
      if (err) return res.writeHead(404).end('Not found');
      res.writeHead(200, { 'content-type': TYPES[path.extname(url)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--port');
  const server = await serve({ port: at > 0 ? Number(process.argv[at + 1]) : 8000, host: '0.0.0.0' });
  const { port } = server.address();
  console.log(`This computer   http://localhost:${port}`);
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const n of nets) if (n.family === 'IPv4' && !n.internal) console.log(`Phone on Wi-Fi  http://${n.address}:${port}`);
  }
}
