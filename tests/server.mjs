// Serves this folder for the tests, on a free port.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.jpg': 'image/jpeg' };
export function serve() {
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost'), file = new URL(`..${pathname === '/' ? '/index.html' : pathname}`, import.meta.url);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file.pathname)] ?? 'application/octet-stream' }).end(body); } catch { res.writeHead(404).end('Not found'); }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ address: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } })));
}
