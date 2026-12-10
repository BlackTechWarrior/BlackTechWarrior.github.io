// Shared helpers for the math tests: load the site's live code, seeded randomness, checks.
// Plain Node built-ins only. Every test loads the code straight from the repo files, so
// the tests always exercise what the site ships.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FULL = process.argv.includes('--full');
export const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/* ── A DOM that absorbs everything ──
   Any property is another stub, any call returns a stub, and it converts to '' / 0.
   Page init code (event wiring, first render) runs against it without effect. */
export function stub(init) {
  const f = function () {};
  Object.assign(f, {
    style: {}, dataset: {}, value: '', innerHTML: '', textContent: '', checked: false, children: [], childNodes: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; }, replace() {} },
    querySelectorAll: () => [], getElementsByTagName: () => [], getElementsByClassName: () => [],
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    getAttribute: () => null, hasAttribute: () => false,
  }, init || {});
  return new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then') return undefined;
      if (k in t) return t[k];
      return stub();
    },
    set(t, k, v) { t[k] = v; return true; },
    apply() { return stub(); },
    construct() { return stub(); },
  });
}

function makeContext(extra) {
  const storage = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }; };
  const document = stub({
    getElementById: () => stub(), querySelector: () => stub(), querySelectorAll: () => [],
    createElement: () => stub(), createElementNS: () => stub(), createTextNode: () => stub(),
    addEventListener() {}, removeEventListener() {}, body: stub(), head: stub(), documentElement: stub(),
    readyState: 'complete', fonts: { ready: new Promise(() => {}) },
  });
  const ctx = {
    console, document, navigator: { clipboard: { writeText: () => Promise.resolve() }, userAgent: 'node' },
    location: { search: '', pathname: '/', hash: '', href: 'http://localhost/' , origin: 'http://localhost' },
    history: { replaceState() {}, pushState() {} },
    localStorage: storage(), sessionStorage: storage(),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} }),
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, getComputedStyle: () => stub(),
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    URLSearchParams, URL, TextEncoder, TextDecoder,
    ResizeObserver: function () { return { observe() {}, disconnect() {}, unobserve() {} }; },
    IntersectionObserver: function () { return { observe() {}, disconnect() {}, unobserve() {} }; },
    MutationObserver: function () { return { observe() {}, disconnect() {} }; },
    fetch: () => new Promise(() => {}),
    gtag() {}, dataLayer: [],
    P14M: stub(), p14mPlayer: () => stub(), P14mPlayer: function () { return stub(); }, p14mDock: () => stub(),
    p14mCopy: () => Promise.resolve(true),
    ...extra,
  };
  vm.createContext(ctx);
  vm.runInContext('globalThis.window = globalThis; globalThis.self = globalThis;', ctx);
  return ctx;
}

// Inline <script> bodies (no src, no type) of an HTML file, in page order.
export function inlineScripts(html) {
  return [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .filter(m => !/\bsrc=/.test(m[1] || '') && !/application\/ld\+json/.test(m[1] || ''))
    .map(m => ({ attrs: m[1] || '', code: m[2] }));
}

/* Load a page's live code into a fresh sandbox.
   page:    path of the HTML file, relative to the repo root
   libs:    lib files to run first (as the page's <script src> would)
   pick:    string that the wanted inline script contains (or a function over {attrs, code})
   exports: names visible in that script's top level; returned on the object (functions,
            const/let values — `let` state is wrapped in a getter/setter pair) */
export function loadPage(page, { libs = [], pick, exports = [], extra } = {}) {
  const ctx = makeContext(extra);
  for (const lib of libs) vm.runInContext(read(lib), ctx, { filename: lib });
  const scripts = inlineScripts(read(page));
  const sel = typeof pick === 'function' ? scripts.filter(pick) : scripts.filter(s => s.code.includes(pick));
  if (!sel.length) throw new Error(`${page}: no inline script matches ${pick}`);
  for (const s of sel) vm.runInContext(s.code, ctx, { filename: page });
  return bind(ctx, exports);
}

// Run plain JS files (lib/*.js) into a sandbox and return the context.
export function loadLibs(libs, extra) {
  const ctx = makeContext(extra);
  for (const lib of libs) vm.runInContext(read(lib), ctx, { filename: lib });
  return ctx;
}

// Run more code in an existing sandbox (eg. a slice of a page) and bind names.
export function bind(ctx, names) {
  const body = names.map(n => `get ${n}() { return ${n}; }, set ${n}(v) { ${n} = v; }`).join(',\n');
  vm.runInContext(`globalThis.__api = {\n${body}\n};`, ctx);
  const api = ctx.__api;
  api.__ctx = ctx;
  api.__run = code => vm.runInContext(code, ctx);
  return api;
}

/* ── Seeded randomness (mulberry32) ── */
export function rng(seed = 1) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = n => Math.floor(next() * n);              // 0 .. n-1
  next.range = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = arr => arr[Math.floor(next() * arr.length)];
  next.bits = w => { let x = 0n; for (let i = 0; i < w; i += 16) x |= BigInt(Math.floor(next() * 65536)) << BigInt(i); return x & ((1n << BigInt(w)) - 1n); };
  return next;
}

/* ── Checks ── */
export function suite(name) {
  const t0 = Date.now();
  const counts = {}, fails = {};
  let total = 0, failed = 0;
  const show = v => typeof v === 'bigint' ? v + 'n' : JSON.stringify(v, (k, x) => typeof x === 'bigint' ? x.toString() + 'n' : x);
  const S = {
    // group: a label for counting ("float/enc32"); msg: built lazily only on failure
    check(group, ok, msg) {
      total++; counts[group] = (counts[group] || 0) + 1;
      if (!ok) { failed++; const f = (fails[group] = fails[group] || []); if (f.length < 5) f.push(typeof msg === 'function' ? msg() : msg); }
      return ok;
    },
    eq(group, got, want, ctx) {
      const ok = typeof got === 'object' && got !== null ? show(got) === show(want) : Object.is(got, want);
      return S.check(group, ok, () => `${typeof ctx === 'function' ? ctx() : ctx ?? ''} got ${show(got)} want ${show(want)}`);
    },
    // Record a crash as a failure instead of stopping the whole file
    guard(group, fn, ctx) {
      try { return fn(); } catch (e) { S.check(group, false, () => `${typeof ctx === 'function' ? ctx() : ctx ?? ''} threw ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); return undefined; }
    },
    get total() { return total; },
    done() {
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      const groups = Object.keys(counts).map(g => `${g}=${counts[g]}`).join(' ');
      console.log(`${failed ? 'FAIL' : 'ok  '} ${name}: ${total} checks, ${failed} failed, ${secs}s${FULL ? ' (full)' : ''}`);
      console.log(`     ${groups}`);
      for (const g in fails) for (const m of fails[g]) console.log(`     ✗ [${g}] ${m}`);
      process.exitCode = failed ? 1 : 0;
    },
  };
  return S;
}
