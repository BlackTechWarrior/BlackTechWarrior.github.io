#!/usr/bin/env node
// Prints /resume/ to peter_moses_resume.pdf with headless Chrome, so the page and the PDF stay one source.
// Run after editing the resume:  node scripts/build-resume-pdf.mjs
// Chrome is found on PATH (google-chrome, chromium, chromium-browser) or set CHROME=/path/to/chrome.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFile, spawnSync } from 'node:child_process';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'peter_moses_resume.pdf');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const r = spawnSync('which', [name], { encoding: 'utf8' });
    if (r.status === 0) return r.stdout.trim();
  }
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (spawnSync('test', ['-x', mac]).status === 0) return mac;
  throw new Error('Chrome not found: set CHROME=/path/to/chrome');
}

const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});

server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/resume/`;
  // async, so this server keeps answering Chrome's requests while it prints
  execFile(findChrome(), ['--headless=new', '--disable-gpu', '--no-pdf-header-footer',
    '--virtual-time-budget=3000', `--print-to-pdf=${out}`, url], { timeout: 60000 }, (err) => {
    server.close();
    if (err) { console.error(err.message); process.exit(1); }
    console.log('wrote', out);
  });
});
