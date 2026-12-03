#!/usr/bin/env node
// A small web server for running the game on this computer: `node serve.mjs`, then open the address it prints.
// A web address (rather than opening index.html as a file) is what lets the browser keep the saved game
// reliably and lets the recorded voice find its clips in voice/.
//
//   node serve.mjs [port] [folder]      port defaults to 8000, folder to the one this file is in
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[2]) || 8000;
const root = resolve(process.argv[3] || fileURLToPath(new URL('.', import.meta.url)));
// The checks set this so that every one of them starts from an empty voice folder, whatever clips the real one holds.
const noVoice = process.env.RIVERA_NO_VOICE === '1';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

const server = createServer(async (req, res) => {
  try {
    let rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    // An empty text answer, not a 404: the game reads it as "no clip here", and the browser logs no error for the checks to trip on.
    if (noVoice && rel.startsWith('/voice/')) { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(''); return; }
    const file = normalize(join(root, rel));
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end('Forbidden'); return; }      // nothing outside the folder
    if ((await stat(file)).isDirectory()) { res.writeHead(302, { Location: rel + '/' }).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Try: node serve.mjs ${port + 1}` : e.message); process.exit(1); });
// This computer only: nothing else on the network can reach it.
server.listen(port, '127.0.0.1', () => console.log(`Rivera Royale is running at http://localhost:${port}/   (Ctrl+C to stop)`));
