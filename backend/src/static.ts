import type { FastifyInstance } from 'fastify';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, extname, normalize } from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/**
 * Serve the built frontend (dist/) when present. In the desktop app the
 * backend serves the SPA directly so the whole app is one local process.
 * In dev, the Vite dev server proxies /api instead, so this is a no-op.
 */
export function registerStatic(app: FastifyInstance, opts?: { dir?: string }): boolean {
  const dir = resolve(opts?.dir ?? process.env.STATIC_DIR ?? '../frontend/dist');
  if (!existsSync(dir)) return false;

  app.setNotFoundHandler((req, reply) => {
    if (req.method !== 'GET' || req.url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'not found' });
    }
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    const rel = normalize(urlPath).replace(/^([/\\])+/, '');
    let file = join(dir, rel);
    if (!file.startsWith(dir)) file = join(dir, 'index.html');
    if (!existsSync(file) || !statSync(file).isFile()) file = join(dir, 'index.html');
    const ext = extname(file).toLowerCase();
    reply.header('Content-Type', MIME[ext] ?? 'application/octet-stream');
    return reply.send(readFileSync(file));
  });
  return true;
}
