import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

function walkFiles(dir, baseDir = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, baseDir));
    } else if (entry.isFile()) {
      const rel = `/${path.relative(baseDir, full).replace(/\\/g, '/')}`;
      if (rel === '/sw.js' || rel === '/sw-precache.json') {
        continue;
      }
      results.push({ rel, full });
    }
  }
  return results;
}

if (!fs.existsSync(DIST_DIR)) {
  throw new Error('dist directory missing');
}

const files = walkFiles(DIST_DIR).sort((a, b) => a.rel.localeCompare(b.rel));
const hash = crypto.createHash('sha256');
for (const file of files) {
  hash.update(file.rel);
  hash.update(fs.readFileSync(file.full));
}
const revision = hash.digest('hex').slice(0, 12);
const urls = ['/', ...files.map((f) => f.rel)];

fs.writeFileSync(
  path.join(DIST_DIR, 'sw-precache.json'),
  `${JSON.stringify({ revision, urls }, null, 2)}\n`,
  'utf8'
);
