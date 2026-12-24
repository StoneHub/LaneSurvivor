// Copies the playable files into dist/ for Cloudflare. No bundling.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const SITE = ['index.html', 'manifest.webmanifest', 'src', 'styles', 'assets'];

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
for (const item of SITE) fs.cpSync(path.join(root, item), path.join(dist, item), { recursive: true });
fs.copyFileSync(path.join(root, 'web', '_headers'), path.join(dist, '_headers'));
console.log('Built dist/');
