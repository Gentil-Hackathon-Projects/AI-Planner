import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { loadProjectEnv } from './loadEnv.js';
import { handleAiRequest } from './aiApi.js';

loadProjectEnv();

const port = Number(process.env.AI_PORT || 8787);
const dist = path.join(process.cwd(), 'dist');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

function serveStatic(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  let file = path.join(dist, decodeURIComponent(url.pathname));
  if (url.pathname === '/' || !path.extname(file)) file = path.join(dist, 'index.html');
  if (!file.startsWith(dist)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      fs.readFile(path.join(dist, 'index.html'), (fallbackError, html) => {
        if (fallbackError) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  if (await handleAiRequest(req, res)) return;
  if (fs.existsSync(dist)) serveStatic(req, res);
  else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'AI API only. Start Vite for the editor.' }));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`AI API listening on http://127.0.0.1:${port}`);
});
