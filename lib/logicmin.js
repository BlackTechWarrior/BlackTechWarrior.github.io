/* Exact two-level logic minimization for up to 6 variables.
   Used by the K-map generator and the state machine designer.

   Minterm m has variable i (0 = first declared) at bit (n - 1 - i).
   A cube fixes the bits in `mask` to the bits in `value`; the rest are free.

   LogicMin.minimize(n, ones, dcs) -> {
     primes:    [cube]   every prime implicant that covers a one
     essential: [cube]   primes that are the only cover of some one
     cover:     [cube]   a minimum cover: fewest cubes, then fewest literals
     exact:     bool     false if the search hit its step budget: cover is valid
                         but may not be minimal
   }
   cube = { mask, value, minterms: [m], covered: [ones it covers] }

   LogicMin.qmColumns(n, ones, dcs) -> the Quine-McCluskey combining columns:
   [[{ mask, value, minterms, used }]], column k holding cubes of 2^k minterms. */
(function (global) {
  'use strict';

  function popcount(x) { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; }
  function popcount32(x) { x = x - ((x >>> 1) & 0x55555555); x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; }

  function mintermsOf(n, mask, value) {
    const out = [];
    for (let m = 0; m < (1 << n); m++) if ((m & mask) === value) out.push(m);
    return out;
  }

  function minimize(n, ones, dcs) {
    // Sorted input, so every caller (K-map groups in Gray order, QM chart, checker)
    // gets the same cover for the same function
    ones = [...new Set(ones)].sort((a, b) => a - b);
    dcs = [...new Set(dcs || [])].sort((a, b) => a - b);
    const size = 1 << n, full = size - 1;
    const onSet = new Set(ones);
    const allowed = new Array(size).fill(false);
    ones.forEach(m => { allowed[m] = true; });
    dcs.forEach(m => { allowed[m] = true; });
    if (ones.length === 0) return { primes: [], essential: [], cover: [], exact: true };

    // Every cube made only of ones and don't-cares
    const valid = [];
    for (let mask = 0; mask <= full; mask++) {
      for (let value = mask; ; value = (value - 1) & mask) {
        const ms = mintermsOf(n, mask, value);
        if (ms.every(m => allowed[m])) valid.push({ mask, value, minterms: ms });
        if (value === 0) break;
      }
    }

    // Primes: inside no larger valid cube, covering at least one 1
    const primes = valid.filter(p =>
      p.minterms.some(m => onSet.has(m)) &&
      !valid.some(q => q.mask !== p.mask && (q.mask & p.mask) === q.mask && (p.value & q.mask) === q.value)
    );
    primes.forEach(p => { p.covered = p.minterms.filter(m => onSet.has(m)); });
    // Larger cubes first, then by first minterm, then by mask, so ties resolve the same way every time
    const order = (a, b) => popcount(a.mask) - popcount(b.mask) || a.minterms[0] - b.minterms[0] || a.mask - b.mask;
    primes.sort(order);

    const coverers = {};
    ones.forEach(m => { coverers[m] = primes.filter(p => (m & p.mask) === p.value); });
    const essential = primes.filter(p => p.covered.some(m => coverers[m].length === 1));

    const r = minCover(ones, primes);
    return { primes, essential, cover: r.cover.slice().sort(order), exact: r.exact };
  }

  // Minimum cover: fewest primes covering every 1, then fewest literals. Each prime
  // costs 1000 + its literal count, so one number orders covers the same way (no cover
  // has 1000 literals). Branch and bound over bit sets of the ones, after dropping
  // primes another prime beats (covers as much with no more literals). Pruning uses a
  // lower bound on the cost still needed and skips a set of uncovered ones already
  // reached at no greater cost. exact is false only if the step budget runs out.
  function minCover(ones, primes) {
    const u = ones.length, W = Math.ceil(u / 32), idx = {};
    ones.forEach((x, i) => { idx[x] = i; });
    const has = (set, i) => (set[i >> 5] >>> (i & 31)) & 1;
    let cand = primes.map(p => {
      const bits = new Array(W).fill(0);
      p.covered.forEach(x => { bits[idx[x] >> 5] |= 1 << (idx[x] & 31); });
      return { p, bits, lits: popcount(p.mask), w: 1000 + popcount(p.mask) };
    });
    const within = (a, b) => { for (let w = 0; w < W; w++) if ((a[w] & b[w]) !== a[w]) return false; return true; };
    const same = (a, b) => { for (let w = 0; w < W; w++) if (a[w] !== b[w]) return false; return true; };
    cand = cand.filter((a, i) => !cand.some((b, k) => {
      if (k === i || b.lits > a.lits || !within(a.bits, b.bits)) return false;
      // b beats a; on an exact tie keep the earlier one
      return !same(a.bits, b.bits) || b.lits < a.lits || k < i;
    }));
    const cov = [];
    for (let i = 0; i < u; i++) cov.push(cand.filter(c => has(c.bits, i)));
    const all = new Array(W).fill(0);
    for (let i = 0; i < u; i++) all[i >> 5] |= 1 << (i & 31);
    const bitsIn = (a, b) => { let k = 0; for (let w = 0; w < W; w++) k += popcount32(a[w] & b[w]); return k; };
    let best = null, bestCost = Infinity, budget = 3000000;
    const seen = new Map();

    // Two lower bounds on the cost still needed; the larger is used.
    // Independent ones: ones no single prime covers two of each need their own prime.
    // Fractional: one i needs at least w/k of some prime covering it, where k is how
    // many still-uncovered ones that prime covers.
    function lowerBound(unc) {
      const blocked = new Array(W).fill(0);
      let ind = 0, frac = 0;
      for (let i = 0; i < u; i++) {
        if (!has(unc, i)) continue;
        let share = Infinity, minW = Infinity;
        for (const c of cov[i]) {
          const s = c.w / bitsIn(c.bits, unc);
          if (s < share) share = s;
          if (c.w < minW) minW = c.w;
        }
        frac += share;
        if (has(blocked, i)) continue;
        ind += minW;
        cov[i].forEach(c => { for (let w = 0; w < W; w++) blocked[w] |= c.bits[w]; });
      }
      return Math.max(ind, Math.ceil(frac - 1e-6));
    }
    function search(chosen, unc, cost) {
      if (--budget < 0 && best) return;
      let pick = -1;
      for (let i = 0; i < u; i++) {
        if (has(unc, i) && (pick < 0 || cov[i].length < cov[pick].length)) pick = i;
      }
      if (pick < 0) {
        if (cost < bestCost) { best = chosen.slice(); bestCost = cost; }
        return;
      }
      if (cost + lowerBound(unc) >= bestCost) return;
      const key = unc.join(',');
      const prev = seen.get(key);
      if (prev !== undefined && prev <= cost) return;
      if (seen.size < 400000) seen.set(key, cost);
      // Try the primes that cover the most still-uncovered ones first
      const opts = cov[pick].map(c => [bitsIn(c.bits, unc), c]).sort((x, y) => y[0] - x[0] || x[1].lits - y[1].lits).map(x => x[1]);
      for (const c of opts) {
        chosen.push(c.p);
        search(chosen, unc.map((x, w) => x & ~c.bits[w]), cost + c.w);
        chosen.pop();
      }
    }
    search([], all, 0);
    return { cover: best, exact: budget >= 0 };
  }

  function qmColumns(n, ones, dcs) {
    const start = [...new Set([...ones, ...(dcs || [])])].sort((a, b) => a - b);
    const full = (1 << n) - 1;
    let column = start.map(m => ({ mask: full, value: m, minterms: [m], used: false }));
    const columns = [column];
    while (column.length) {
      const next = [], seen = new Set();
      for (let i = 0; i < column.length; i++) {
        for (let j = i + 1; j < column.length; j++) {
          const a = column[i], b = column[j];
          if (a.mask !== b.mask) continue;
          const diff = a.value ^ b.value;
          if (popcount(diff) !== 1) continue;
          a.used = b.used = true;
          const mask = a.mask & ~diff, value = a.value & mask;
          const key = mask + ':' + value;
          if (seen.has(key)) continue;
          seen.add(key);
          next.push({ mask, value, minterms: mintermsOf(n, mask, value), used: false });
        }
      }
      if (!next.length) break;
      next.sort((a, b) => a.minterms[0] - b.minterms[0]);
      columns.push(next);
      column = next;
    }
    return columns;
  }

  // Product term for a cube, literals in variable order: A·B'
  function cubeToTerm(cube, vars) {
    const n = vars.length, lits = [];
    vars.forEach((v, i) => {
      const bit = 1 << (n - 1 - i);
      if (cube.mask & bit) lits.push(cube.value & bit ? v : v + "'");
    });
    return lits.length ? lits.join('·') : '1';
  }

  // Sum term for a cube of zeros: (A + B')
  function cubeToSum(cube, vars) {
    const n = vars.length, lits = [];
    vars.forEach((v, i) => {
      const bit = 1 << (n - 1 - i);
      if (cube.mask & bit) lits.push(cube.value & bit ? v + "'" : v);
    });
    return lits.length ? '(' + lits.join(' + ') + ')' : '(0)';
  }

  // Cube written as bits with dashes for free variables: 1-0-
  function cubeToPattern(cube, n) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const bit = 1 << (n - 1 - i);
      s += cube.mask & bit ? (cube.value & bit ? '1' : '0') : '-';
    }
    return s;
  }

  global.LogicMin = { minimize, minCover, qmColumns, cubeToTerm, cubeToSum, cubeToPattern, popcount };
})(typeof window !== 'undefined' ? window : globalThis);
