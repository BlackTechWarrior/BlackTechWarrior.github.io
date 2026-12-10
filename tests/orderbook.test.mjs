// orderbook/index.html: price-time priority, partial fills, cancels, iceberg refills,
// step-by-step timeline replay vs instant matching, and seedBook invariants against
// an independent flat-list reference engine.
import { loadPage, rng, suite, FULL } from './harness.mjs';

const O = loadPage('orderbook/index.html', {
  pick: 'function matchOrder',
  exports: [
    'createOrder', 'matchOrder', 'addToBook', 'cancelOrder',
    'takeSnapshot', 'restoreSnapshot', 'applyStep', 'seedBook',
    'levelQty', 'levelVisibleQty', 'hiddenQty',
    'book', 'trades', 'allOrders', 'nextOrderId', 'tl',
  ],
});

function fresh() {
  O.nextOrderId = 1;
  O.book = { bids: [], asks: [] };
  O.allOrders = {};
  O.trades = [];
  O.tl = null;
}

// Independent reference: flat list of resting orders, integer cents, seq for FIFO time priority.
function refEngine() {
  const rest = [];
  let seq = 0;
  const trades = [];
  function bestOpp(side) {
    const opp = rest.filter(o => o.side !== side && o.rem > 0);
    opp.sort((a, b) => side === 'buy'
      ? (a.p - b.p || a.seq - b.seq)
      : (b.p - a.p || a.seq - b.seq));
    return opp[0];
  }
  return {
    trades,
    submit(id, side, type, p, q, vis, tot) {
      let rem = q;
      while (rem > 0) {
        const r = bestOpp(side);
        if (!r) break;
        if (type === 'limit' && (side === 'buy' ? p < r.p : p > r.p)) break;
        const f = Math.min(rem, r.rem);
        rem -= f;
        r.rem -= f;
        r.filled += f;
        trades.push([side === 'buy' ? id : r.id, side === 'buy' ? r.id : id, r.p, f]);
        if (r.rem === 0 && r.tot && r.filled < r.tot) {
          r.rem = Math.min(r.vis, r.tot - r.filled);
          r.seq = seq++;
        }
      }
      if (type === 'limit' && rem > 0) {
        rest.push({ id, side, p, rem, filled: q - rem, seq: seq++, vis, tot });
      }
      return rem;
    },
    cancel(id) {
      const o = rest.find(o => o.id === id);
      if (o) o.rem = 0;
    },
    depth(side) {
      const m = new Map();
      for (const o of rest) {
        if (o.side === side && o.rem > 0) m.set(o.p, (m.get(o.p) || 0) + o.rem);
      }
      return [...m].sort((a, b) => side === 'buy' ? b[0] - a[0] : a[0] - b[0]);
    },
  };
}

function bookDepth(side) {
  return (side === 'buy' ? O.book.bids : O.book.asks)
    .map(l => [Math.round(l.price * 100), O.levelQty(l)]);
}

const S = suite('orderbook');
const rand = rng(0x0B0042);

// ── Random order streams: instant matching and step-by-step timeline replay ──
const runs = FULL ? 3000 : 400;
for (let run = 0; run < runs; run++) {
  fresh();
  const R = refEngine();
  const stepMode = run % 2 === 1;
  const tag = stepMode ? 'step' : 'instant';
  const ids = [];
  const nOps = rand.range(5, 40);
  for (let k = 0; k < nOps; k++) {
    if (rand() < 0.1 && ids.length) {
      const id = rand.pick(ids);
      O.cancelOrder(id);
      R.cancel(id);
      continue;
    }
    const side = rand() < 0.5 ? 'buy' : 'sell';
    const type = rand() < 0.2 ? 'market' : 'limit';
    const pc = rand.range(9990, 10010);
    const q = rand.range(1, 120);
    const iceberg = type === 'limit' && rand() < 0.1;
    const vis = iceberg ? rand.range(1, 30) : null;
    const tot = iceberg ? q + rand.range(0, 300) : null;
    const o = O.createOrder(
      side, type, type === 'market' ? null : pc / 100,
      iceberg ? vis : q,
      iceberg ? { visibleQty: vis, totalQty: tot } : {},
    );
    ids.push(o.id);
    const tBefore = O.trades.length;
    if (stepMode) {
      const snap = O.takeSnapshot();
      const steps = O.matchOrder(o);
      O.restoreSnapshot(snap);
      steps.forEach((st, i) => { if (i > 0) O.applyStep(st); });
    } else {
      O.matchOrder(o);
    }
    R.submit(o.id, side, type, type === 'market' ? null : pc, iceberg ? vis : q, vis, tot);

    const gotTrades = O.trades.slice(tBefore).map(t => [t.buyOrderId, t.sellOrderId, Math.round(t.price * 100), t.qty]);
    const wantTrades = R.trades.slice(tBefore);
    if (!S.eq(`${tag} trades`, gotTrades, wantTrades, () => `run=${run} op=${k} ${side} ${type} ${pc} q=${q} ice=${iceberg}`)) break;

    let depthOk = true;
    for (const s of ['buy', 'sell']) {
      if (!S.eq(`${tag} depth`, bookDepth(s), R.depth(s), () => `run=${run} op=${k} ${s}`)) { depthOk = false; break; }
    }
    if (!depthOk) break;

    const bb = O.book.bids[0], ba = O.book.asks[0];
    S.check('uncrossed book', !(bb && ba && bb.price >= ba.price), () => `bid=${bb?.price} ask=${ba?.price}`);
  }
}

// ── Targeted price-time priority, partial fill and iceberg refill checks ──
{
  fresh();
  const s1 = O.createOrder('sell', 'limit', 100.00, 30); O.matchOrder(s1);
  const s2 = O.createOrder('sell', 'limit', 100.00, 50); O.matchOrder(s2);
  const s3 = O.createOrder('sell', 'limit', 100.05, 40); O.matchOrder(s3);
  const b1 = O.createOrder('buy', 'limit', 100.05, 95); O.matchOrder(b1);
  const fills = O.trades.map(t => [t.sellOrderId, Math.round(t.price * 100), t.qty]);
  S.eq('price-time FIFO partial', fills, [[s1.id, 10000, 30], [s2.id, 10000, 50], [s3.id, 10005, 15]]);
  S.eq('remainder resting ask', bookDepth('sell'), [[10005, 25]]);
  S.eq('remainder resting bid', bookDepth('buy'), []);
}

// ── seedBook invariants: never crossed across spread widths ──
const seedRuns = FULL ? 5000 : 500;
for (let i = 0; i < seedRuns; i++) {
  const ticks = rand.range(1, 8);
  O.seedBook(100.00, { spreadTicks: ticks });
  const bb = O.book.bids[0], ba = O.book.asks[0];
  S.check('seed uncrossed', !(bb && ba && bb.price >= ba.price), () => `ticks=${ticks} bid=${bb?.price} ask=${ba?.price}`);
}

S.done();
