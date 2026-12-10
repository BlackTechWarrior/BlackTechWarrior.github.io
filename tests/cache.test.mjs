// cache/index.html: address split, hit/miss/way/evicted tag for every configuration the page
// offers (block 1/2/4, 4/8/16 lines, direct mapped to fully associative, LRU/FIFO/random)
// against reference LRU/FIFO models, and the claims each preset pattern's briefing makes.
import { loadPage, rng, suite, FULL } from './harness.mjs';

const C = loadPage('cache/index.html', {
  pick: 'function accessAddress',
  exports: ['blockSize', 'totalLines', 'associativity', 'replacePolicy', 'recalc', 'initCache', 'accessHistory', 'stats', 'globalTimer',
    'accessAddress', 'decompose', 'generatePreset', 'rand', 'offsetBits', 'indexBits', 'tagBits', 'numSets'],
});
const T = suite('cache');
const R = rng(7);
const N = FULL ? 10 : 1;

function configure(b, l, a, p, rand) {
  C.blockSize = b; C.totalLines = l; C.associativity = a; C.replacePolicy = p;
  C.recalc(); C.initCache(); C.accessHistory = []; C.stats = { hits: 0, misses: 0 }; C.globalTimer = 0;
  if (rand) C.rand = rand;
}
// mulberry32 for the random policy: the page and the reference draw the same victims
const victims = seed => { const r = rng(seed); return () => r(); };

// Reference 1: ways tracked explicitly; fills the lowest empty way; victims by recency/arrival
function refWays(b, l, a, pol, addrs, rand) {
  const ns = l / a, W = Array.from({ length: ns }, () => Array(a).fill(null));
  const rec = Array.from({ length: ns }, () => []), q = Array.from({ length: ns }, () => []);
  return addrs.map(x => {
    const blk = Math.floor(x / b), s = blk % ns, tag = Math.floor(blk / ns), ways = W[s];
    let w = ways.indexOf(tag);
    if (w >= 0) { rec[s] = rec[s].filter(v => v !== w); rec[s].push(w); return { hit: true, index: s, tag, offset: x % b, way: w, evictedTag: null }; }
    w = ways.indexOf(null); let ev = null;
    if (w < 0) { w = pol === 'lru' ? rec[s][0] : pol === 'fifo' ? q[s][0] : Math.floor(rand() * a); ev = ways[w]; }
    ways[w] = tag;
    rec[s] = rec[s].filter(v => v !== w); rec[s].push(w);
    q[s] = q[s].filter(v => v !== w); q[s].push(w);
    return { hit: false, index: s, tag, offset: x % b, way: w, evictedTag: ev };
  });
}
// Reference 2: each set as an ordered list of tags (LRU: move to back on hit; FIFO: don't)
function refList(b, l, a, pol, addrs) {
  const ns = l / a, sets = Array.from({ length: ns }, () => []);
  return addrs.map(x => {
    const blk = Math.floor(x / b), s = blk % ns, tag = Math.floor(blk / ns), set = sets[s];
    const i = set.indexOf(tag);
    if (i >= 0) { if (pol === 'lru') set.push(set.splice(i, 1)[0]); return { hit: true, ev: null }; }
    const ev = set.length === a ? set.shift() : null;
    set.push(tag); return { hit: false, ev };
  });
}

const cfgs = [];
for (const b of [1, 2, 4]) for (const l of [4, 8, 16]) for (let a = 1; a <= l; a *= 2) for (const p of ['lru', 'fifo', 'random']) cfgs.push([b, l, a, p]);

for (const [b, l, a, p] of cfgs) {
  configure(b, l, a, p);
  const ob = Math.log2(b), ib = Math.log2(l / a);
  T.eq('bit split', [C.offsetBits, C.indexBits, C.tagBits, C.numSets], [ob, ib, 8 - ob - ib, l / a], `b=${b} l=${l} a=${a}`);
  for (let x = 0; x < 256; x++) {
    const d = C.decompose(x);
    T.eq('decompose', [d.tag, d.index, d.offset], [x >> (ob + ib), (x >> ob) & ((1 << ib) - 1), x & (b - 1)], `b=${b} l=${l} a=${a} addr=${x}`);
  }
  for (let trial = 0; trial < 60 * N; trial++) {
    const n = 1 + R.int(60), span = [4, 16, 64, 256][trial % 4];
    const addrs = Array.from({ length: n }, () => R.int(span));
    const seed = R.int(2 ** 31);
    configure(b, l, a, p, victims(seed));
    const got = addrs.map(x => ({ ...C.accessAddress(x) }));
    const want = refWays(b, l, a, p, addrs, victims(seed));
    const ctx = i => () => `b=${b} l=${l} a=${a} ${p} trace=${JSON.stringify(addrs.slice(0, i + 1))}`;
    for (let i = 0; i < n; i++) {
      const g = got[i], w = want[i];
      if (!T.eq('access', [g.hit, g.index, g.tag, g.offset, g.way, g.evictedTag ?? null], [w.hit, w.index, w.tag, w.offset, w.way, w.evictedTag], ctx(i))) break;
    }
    T.eq('stats', [C.stats.hits, C.stats.misses], [want.filter(x => x.hit).length, want.filter(x => !x.hit).length], ctx(n - 1));
    if (p !== 'random') {
      const lst = refList(b, l, a, p, addrs);
      T.eq('hits vs tag-list model', got.map(g => g.hit), lst.map(x => x.hit), ctx(n - 1));
      T.eq('evictions vs tag-list model', got.map(g => g.evictedTag ?? null), lst.map(x => x.ev), ctx(n - 1));
    }
  }
}

// Preset patterns: what each briefing promises, under every configuration
for (const [b, l, a, p] of cfgs) {
  configure(b, l, a, p);
  for (const name of ['sequential', 'temporal', 'thrashing', 'stride', 'lru-vs-fifo', 'column']) {
    configure(b, l, a, p);
    const pr = C.generatePreset(name);
    const ctx = `${name} b=${b} l=${l} a=${a} ${p}`;
    if (pr.blocked) { T.check('preset blocked only below 2-way', name === 'lru-vs-fifo' && a < 2, ctx); continue; }
    T.check('preset addresses in range', pr.addresses.every(x => Number.isInteger(x) && x >= 0 && x < 256), ctx);
    configure(b, l, a, p, victims(1));
    const res = pr.addresses.map(x => ({ ...C.accessAddress(x) }));
    const Nn = res.length, hits = res.filter(r => r.hit).length, ns = l / a;
    if (name === 'sequential') T.eq('sequential: one miss per block', hits, Nn - Nn / b, ctx);
    if (name === 'temporal') T.check('temporal: second pass hits', res.slice(Nn / 2).every(r => r.hit), ctx);
    if (name === 'thrashing') {
      T.check('thrashing: all set 0', res.every(r => r.index === 0), ctx);
      if (a === 1) T.eq('thrashing: direct mapped never hits', hits, 0, ctx);
    }
    if (name === 'column') T.check('column: all set 0', res.every(r => r.index === 0), ctx);
    if (name === 'stride') {
      if (ns === 1) T.check('stride: fully associative second pass hits', res.slice(Nn / 2).every(r => r.hit), ctx);
      else {
        T.eq('stride: half the sets used', new Set(res.map(r => r.index)).size, ns / 2, ctx);
        if (p !== 'random') T.eq('stride: second pass misses', res.slice(Nn / 2).filter(r => r.hit).length, 0, ctx);
      }
    }
    if (name === 'lru-vs-fifo') {
      T.check('lru-vs-fifo: all set 0', res.every(r => r.index === 0), ctx);
      T.eq('lru-vs-fifo: fills every way', pr.addresses.length - 5, a, ctx);
      if (p !== 'random') T.eq('lru-vs-fifo: re-access hits only under LRU', res[a + 2].hit, p === 'lru', ctx);
    }
  }
}

T.done();
