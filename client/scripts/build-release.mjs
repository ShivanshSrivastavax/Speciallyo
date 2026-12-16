import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { build, loadEnv } from 'vite';

const root = process.cwd();
const { VITE_API_URL } = loadEnv('production', root, 'VITE_');
let api;
try {
  api = new URL(VITE_API_URL);
} catch {
  throw new Error('Set VITE_API_URL to the HTTPS origin of the deployed Speciallyo API.');
}

if (api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' || api.search || api.hash
    || /^(?:localhost|.*\.localhost|127\.|0\.0\.0\.0$|\[::1\]$)/i.test(api.hostname)) {
  throw new Error('VITE_API_URL must be a hosted HTTPS origin, without a path or credentials.');
}

process.env.VITE_API_URL = api.origin;
await build({ root, mode: 'production', build: { outDir: 'dist', emptyOutDir: true } });

const output = join(root, 'dist');
const secretPatterns = [
  /postgres(?:ql)?:\/\/[^\s'"`]+:[^\s'"`]+@/i,
  /\bre_[a-z0-9]{8,}_[a-z0-9]{10,}\b/i,
];
for (const file of await readdir(output, { recursive: true })) {
  if (!/\.(?:js|css|html|json|map)$/i.test(file)) continue;
  const content = await readFile(join(output, file), 'utf8');
  if (secretPatterns.some((pattern) => pattern.test(content))) {
    throw new Error(`Credential-like value detected in the frontend artifact: ${file}`);
  }
}
console.log('Release frontend verified.');
