// UI & Toast QA invariants across shared.css, lib/arith.js, and every tool page.
// Guards against empty/always-visible toast pills, missing CSS rules for JS-toggled
// classes, timer races on rapid toasts, missing ARIA live regions, and overlay defects.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, read, inlineScripts, suite } from './harness.mjs';

const S = suite('ui invariants (toasts & overlays)');

/* ── Helpers ── */
function walkHtml(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkHtml(p));
    else if (e.name.endsWith('.html')) out.push(path.relative(ROOT, p));
  }
  return out.sort();
}

function makeFakeTimers() {
  let now = 0, nextId = 1;
  const timers = new Map();
  return {
    setTimeout(fn, ms = 0) {
      const id = nextId++;
      timers.set(id, { fn, at: now + Math.max(0, ms) });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      const target = now + ms;
      while (true) {
        let soonest = null;
        for (const [id, t] of timers) {
          if (t.at <= target && (!soonest || t.at < soonest.t.at)) soonest = { id, t };
        }
        if (!soonest) break;
        now = soonest.t.at;
        timers.delete(soonest.id);
        soonest.t.fn();
      }
      now = target;
    },
    get pending() { return timers.size; },
  };
}

function makeElement(tag, id, cls) {
  const classes = new Set((cls || '').split(/\s+/).filter(Boolean));
  const attrs = Object.create(null);
  return {
    tagName: tag.toUpperCase(),
    id: id || '',
    textContent: '',
    hidden: true,
    style: {},
    offsetWidth: 0,
    onclick: null,
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) {
        const on = force === undefined ? !classes.has(c) : !!force;
        if (on) classes.add(c); else classes.delete(c);
        return on;
      },
      contains(c) { return classes.has(c); },
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return k in attrs ? attrs[k] : null; },
    hasAttribute(k) { return k in attrs; },
  };
}

/* ── 1. shared.css contract ── */
const sharedCss = read('shared.css');
const toastBlock = sharedCss.match(/\.toast\s*\{[^}]*\}/);
S.check('css/.toast exists', !!toastBlock, 'shared.css missing .toast rule');
S.check('css/.toast hidden by default', !!toastBlock && /\bdisplay\s*:\s*none\b/.test(toastBlock[0]), '.toast must default to display: none');
S.check('css/.toast.show visible', /\.toast\.show\s*\{[^}]*\bdisplay\s*:\s*block\b/.test(sharedCss), 'shared.css missing .toast.show { display: block }');
S.check('css/.toast:empty hidden', /\.toast:empty[^{]*\{[^}]*\bdisplay\s*:\s*none\b/.test(sharedCss), 'shared.css missing .toast:empty guard');
S.check('css/.toast[hidden] hidden', /\.toast\[hidden\][^{]*\{[^}]*\bdisplay\s*:\s*none\b/.test(sharedCss), 'shared.css missing .toast[hidden] guard');
S.check('css/.toast reduced-motion', /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.toast\b/.test(sharedCss), 'shared.css missing reduced-motion guard for .toast');
S.check('css/.toast print hidden', /@media\s+print\s*\{[^}]*\.toast\b[^}]*display\s*:\s*none/.test(sharedCss), 'shared.css missing @media print hide for .toast');

/* ── 2. HTML invariants across every page in the site ── */
const htmlFiles = walkHtml(ROOT);
for (const rel of htmlFiles) {
  const html = read(rel);

  // Every static .toast element must start hidden and carry status live-region semantics
  for (const m of html.matchAll(/<([a-z0-9-]+)\b([^>]*\bclass="(?:[^"]*\s)?toast(?:\s[^"]*)?"[^>]*)>/gi)) {
    const attrs = m[2];
    const isHidden = /\bhidden\b/i.test(attrs) || /style="[^"]*display\s*:\s*none/i.test(attrs);
    S.check('html/toast hidden', isHidden, () => `${rel}: static .toast element is not hidden on load: ${m[0]}`);
    S.check('html/toast aria', /\brole="status"/i.test(attrs) && /\baria-live="polite"/i.test(attrs), () => `${rel}: .toast missing role="status" aria-live="polite": ${m[0]}`);
  }

  // Every static .ca-toast element must carry ARIA status semantics and CSS opacity: 0
  for (const m of html.matchAll(/<([a-z0-9-]+)\b([^>]*\bclass="[^"]*\bca-toast\b[^"]*"[^>]*)>/gi)) {
    const attrs = m[2];
    S.check('html/ca-toast aria', /\brole="status"/i.test(attrs) && /\baria-live="polite"/i.test(attrs), () => `${rel}: .ca-toast missing role="status" aria-live="polite"`);
    S.check('css/ca-toast hidden', /\.ca-toast\s*\{[^}]*opacity\s*:\s*0\b[^}]*pointer-events\s*:\s*none\b/s.test(html), () => `${rel}: .ca-toast must start with opacity: 0 and pointer-events: none`);
  }

  // Every static empty .err box must start hidden
  for (const m of html.matchAll(/<div\b([^>]*\bclass="[^"]*\berr\b[^"]*"[^>]*)><\/div>/gi)) {
    const attrs = m[1];
    const isHidden = /\bhidden\b/i.test(attrs) || /style="[^"]*display\s*:\s*none/i.test(attrs);
    S.check('html/err hidden', isHidden, () => `${rel}: empty .err element is not hidden on load: ${m[0]}`);
  }
}

/* ── 3. Sticky player halo matches card surface on adders & multipliers ── */
for (const page of ['adders/index.html', 'multipliers/index.html']) {
  const html = read(page);
  S.check('css/sticky player surface', /\.race-player\s*\{[^}]*box-shadow:\s*0 0 0 var\(--s-3\) var\(--surface\)/.test(html), () => `${page}: sticky .race-player box-shadow must use var(--surface)`);
}

/* ── 4. Runtime lifecycle tests for P14MArith.showToast & copyLearnPrompt ── */
{
  const timers = makeFakeTimers();
  const toastEl = makeElement('div', 'toast', 'toast');
  let copyOk = true;
  const p14mCopy = function () {
    p14mCopy.shown = false;
    return Promise.resolve(copyOk);
  };
  p14mCopy.shown = false;

  const ctx = {
    document: { getElementById: id => (id === 'toast' ? toastEl : null) },
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    p14mCopy,
  };
  vm.createContext(ctx);
  vm.runInContext('globalThis.window = globalThis;', ctx);
  vm.runInContext(read('lib/arith.js'), ctx, { filename: 'lib/arith.js' });
  const A = ctx.P14MArith;

  // Empty / whitespace / null / undefined must never reveal the toast
  for (const blank of ['', '   ', '\n\t', null, undefined]) {
    A.showToast(blank);
    S.eq('arith/toast ignores blank', { hidden: toastEl.hidden, show: toastEl.classList.contains('show'), text: toastEl.textContent, pending: timers.pending }, { hidden: true, show: false, text: '', pending: 0 }, () => `blank=${JSON.stringify(blank)}`);
  }

  // Showing a valid message reveals it and auto-hides after 2200ms
  A.showToast('Enter a delay');
  S.eq('arith/toast shows', { hidden: toastEl.hidden, show: toastEl.classList.contains('show'), text: toastEl.textContent }, { hidden: false, show: true, text: 'Enter a delay' });
  timers.advance(2199);
  S.eq('arith/toast stays before timeout', toastEl.classList.contains('show'), true);
  timers.advance(1);
  S.eq('arith/toast hides on timeout', { hidden: toastEl.hidden, show: toastEl.classList.contains('show'), text: toastEl.textContent }, { hidden: true, show: false, text: '' });

  // Rapid consecutive toasts cancel the earlier timer so the second gets its full duration
  A.showToast('First');
  timers.advance(1500);
  A.showToast('Second');
  timers.advance(1000); // t=2500 (past First's 2200ms, 1200ms left for Second)
  S.eq('arith/toast rapid keeps second', { hidden: toastEl.hidden, show: toastEl.classList.contains('show'), text: toastEl.textContent }, { hidden: false, show: true, text: 'Second' });
  timers.advance(1200);
  S.eq('arith/toast rapid hides cleanly', { hidden: toastEl.hidden, show: toastEl.classList.contains('show'), text: toastEl.textContent }, { hidden: true, show: false, text: '' });

  // Missing DOM target must not throw
  S.guard('arith/toast missing element', () => A.showToast('Hello', 'nonexistent'));

  // copyLearnPrompt: shows toast when button inline feedback wasn't shown, suppresses when shown
  await (async () => {
    copyOk = true;
    A.copyLearnPrompt('hello', 'prompt');
    await Promise.resolve();
    S.eq('arith/copy shows fallback toast', { show: toastEl.classList.contains('show'), text: toastEl.textContent }, { show: true, text: 'Copied prompt' });
    timers.advance(2200);
    S.eq('arith/copy fallback toast hides', toastEl.classList.contains('show'), false);

    // When p14mCopy already showed "Copied" on the button, do not double-notify with a toast
    ctx.p14mCopy = function () {
      ctx.p14mCopy.shown = true;
      return Promise.resolve(true);
    };
    A.copyLearnPrompt('hello', 'prompt');
    await Promise.resolve();
    S.eq('arith/copy suppresses duplicate toast', { hidden: toastEl.hidden, show: toastEl.classList.contains('show') }, { hidden: true, show: false });

    // On failure, always show error toast
    ctx.p14mCopy = function () {
      ctx.p14mCopy.shown = false;
      return Promise.resolve(false);
    };
    A.copyLearnPrompt('hello', 'prompt');
    await Promise.resolve();
    S.eq('arith/copy failure shows error toast', { show: toastEl.classList.contains('show'), hidden: toastEl.hidden }, { show: true, hidden: false });
    timers.advance(2200);
    S.eq('arith/copy failure toast hides', toastEl.hidden, true);
  })();
}

/* ── 5. Verify every inline page toast helper handles blank input, rapid calls, and cleanup ── */
const pageToastSpecs = [
  { file: 'kmap/index.html', fn: 'showToast', dur: 1800, elId: 'toast', cls: 'show' },
  { file: 'bits/index.html', fn: 'showToast', dur: 1800, elId: 'toast', cls: 'show' },
  { file: 'orderbook/index.html', fn: 'showToast', dur: 2000, elId: 'toast', cls: 'show' },
  { file: 'float/index.html', fn: 'showToast', dur: 1600, elId: null, cls: 'show' },
  { file: 'fsm/index.html', fn: 'toast', dur: 2200, elId: 'toast', cls: 'show' },
  { file: 'cache/index.html', fn: 'showToast', dur: 2000, elId: 'ca-toast', cls: 'visible' },
];

function extractFn(src, name) {
  const m = new RegExp(`((?:(?:let|var|const)\\s+toastTimer(?:\\s*=[^;]+)?;\\s*)?function\\s+${name}\\s*\\([^)]*\\)\\s*)\\{`).exec(src);
  if (!m) return null;
  let i = m.index + m[0].length, depth = 1;
  while (i < src.length && depth > 0) {
    const ch = src[i++];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  return depth === 0 ? src.slice(m.index, i) : null;
}

for (const spec of pageToastSpecs) {
  const html = read(spec.file);
  const scripts = inlineScripts(html).map(s => s.code).join('\n');
  const fnSrc = extractFn(scripts, spec.fn);
  S.check(`page-toast/${spec.file} found`, !!fnSrc, () => `${spec.file}: could not locate function ${spec.fn}`);
  if (!fnSrc) continue;

  const timers = makeFakeTimers();
  let el = spec.elId ? makeElement('div', spec.elId, spec.elId === 'ca-toast' ? 'ca-toast' : 'toast') : null;
  const ctx = {
    document: {
      getElementById: id => (el && id === el.id ? el : null),
      querySelector: sel => (sel === '.toast' ? el : null),
      createElement: tag => makeElement(tag, '', ''),
      body: { appendChild: node => { el = node; return node; } },
    },
    $: id => (el && id === el.id ? el : null),
    toast: el,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(fnSrc, ctx, { filename: spec.file });
  const call = ctx[spec.fn];

  // Blank message is ignored
  call('');
  call('   ');
  S.check(`page-toast/${spec.file} ignores blank`, !el || (!el.classList.contains(spec.cls) && el.textContent === ''), () => `${spec.file}: blank toast became visible`);

  // Valid message shows, rapid call resets timer, then hides cleanly
  call('First msg');
  S.check(`page-toast/${spec.file} shows`, !!el && el.classList.contains(spec.cls) && el.textContent === 'First msg', () => `${spec.file}: failed to show toast`);
  if (spec.elId === null) {
    S.check(`page-toast/${spec.file} dynamic aria`, el.getAttribute('role') === 'status' && el.getAttribute('aria-live') === 'polite', () => `${spec.file}: dynamic .toast missing ARIA live attributes`);
  }
  timers.advance(Math.floor(spec.dur * 0.7));
  call('Second msg');
  timers.advance(Math.floor(spec.dur * 0.5)); // past first timer, before second timer
  S.check(`page-toast/${spec.file} rapid resets timer`, el.classList.contains(spec.cls) && el.textContent === 'Second msg', () => `${spec.file}: stale timer hid second toast early`);
  timers.advance(spec.dur);
  S.check(`page-toast/${spec.file} auto-hides`, !el.classList.contains(spec.cls), () => `${spec.file}: toast did not hide after timeout`);
}

/* ── 6. Sitemap completeness & integrity (no dead URLs, no missing crawlable pages) ── */
{
  const smXml = read('sitemap.xml');
  const smUrls = [...smXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const smSet = new Set(smUrls);
  S.eq('sitemap/no duplicates', smUrls.length, smSet.size, 'sitemap.xml contains duplicate <loc> entries');

  const crawlable = new Set();
  for (const rel of htmlFiles) {
    if (rel === '404.html' || rel === 'og-template.html') continue;
    const html = read(rel);
    if (/<meta[^>]*name=["']robots["'][^>]*noindex/i.test(html)) continue;
    const url = rel === 'index.html' ? 'https://p14m.com/' : 'https://p14m.com/' + rel.replace(/index\.html$/, '');
    crawlable.add(url);
    S.check('sitemap/covers page', smSet.has(url), () => `missing from sitemap.xml: ${url}`);
    const canon = (html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) || [])[1];
    if (canon) S.eq('sitemap/canonical matches', canon, url, () => `${rel}`);
  }
  for (const u of smUrls) {
    S.check('sitemap/no dead urls', crawlable.has(u), () => `dead or non-crawlable URL in sitemap.xml: ${u}`);
  }
}

S.done();
