// bits/index.html: the expression evaluator at 4/8/16/32 bits against a BigInt reference,
// step by step (every intermediate value, overflow flags, the move record of each shift
// and rotate), literal parsing past 2^53, formatting, nextPow2 and the sprint answers.
import { loadPage, rng, suite, FULL } from './harness.mjs';

const E = loadPage('bits/index.html', {
  pick: 'function evalAST',
  exports: ['bitWidth', 'tokenize', 'parseExpr', 'evalAST', 'parseValue', 'toSigned', 'toUnsigned', 'applyMask',
    'fmtHex', 'fmtOct', 'fmtBin', 'fmtDec', 'fmtUnsigned', 'nextPow2', 'newQuestion', 'sprint', 'SPRINT_TASKS'],
});
const T = suite('bits');
const R = rng(2024);
const N = FULL ? 10 : 1;
const W = [4, 8, 16, 32];

function ref(w) {
  const M = (1n << BigInt(w)) - 1n, H = 1n << BigInt(w - 1), Wn = BigInt(w);
  const u = x => ((x % (M + 1n)) + (M + 1n)) % (M + 1n);
  const s = x => { x = u(x); return x >= H ? x - (M + 1n) : x; };
  const sOver = v => v < -H || v > H - 1n, uOver = v => v < 0n || v > M;
  const flags = (sv, uv) => { const a = sv !== undefined && sOver(sv), b = uv !== undefined && uOver(uv); return a || b ? { signedOverflow: a, unsignedOverflow: b } : null; };
  return { M, H, u, s,
    bin(op, a, b, cnt) {   // a, b unsigned BigInt; cnt = shift count as the page reads it
      switch (op) {
        case '+': return { v: u(a + b), of: flags(s(a) + s(b), a + b) };
        case '-': return { v: u(a - b), of: flags(s(a) - s(b), a - b) };
        case '*': return { v: u(a * b), of: flags(s(a) * s(b), a * b) };
        case '/': if (b === 0n) throw new Error('div0'); return { v: u(s(a) / s(b)), of: flags(s(a) / s(b)) };
        case '%': if (b === 0n) throw new Error('div0'); return { v: u(s(a) % s(b)), of: null };
        case '&': return { v: a & b, of: null };
        case '|': return { v: a | b, of: null };
        case '^': return { v: a ^ b, of: null };
        case '==': return { v: a === b ? 1n : 0n, of: null };
        case '!=': return { v: a !== b ? 1n : 0n, of: null };
        case '<<': { const c = cnt > Wn + 1n ? Wn + 1n : cnt;   // past the width only "nonzero or not" matters
          return { v: cnt >= Wn ? 0n : u(a << cnt), of: flags(s(a) << c, a << c), move: true }; }
        case '>>': return { v: cnt >= Wn ? (s(a) < 0n ? M : 0n) : u(s(a) >> cnt), of: null, move: true };
        case '>>>': return { v: cnt >= Wn ? 0n : a >> cnt, of: null, move: true };
      }
    },
    fn(name, a, b) {
      const k = b === undefined ? 0n : u(b) % Wn;
      switch (name) {
        case 'rol': return { v: k === 0n ? a : u((a << k) | (a >> (Wn - k))), move: k };
        case 'ror': return { v: k === 0n ? a : u((a >> k) | (a << (Wn - k))), move: k };
        case 'popcount': { let c = 0n, x = a; while (x) { c += x & 1n; x >>= 1n; } return { v: c }; }
        case 'clz': { if (!a) return { v: Wn }; let c = 0n; for (let i = w - 1; i >= 0 && !((a >> BigInt(i)) & 1n); i--) c++; return { v: c }; }
        case 'ctz': { if (!a) return { v: Wn }; let c = 0n, x = a; while (!(x & 1n)) { x >>= 1n; c++; } return { v: c }; }
        case 'udiv': if (b === 0n) throw new Error('div0'); return { v: a / b };
        case 'urem': if (b === 0n) throw new Error('div0'); return { v: a % b };
      }
    },
  };
}

/* Random expressions as trees, printed fully parenthesised, evaluated by the reference in
   the page's order (left operand, right operand, then the node) into the list of steps */
const BIN = ['+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>', '>>>', '==', '!='];
const FN1 = ['popcount', 'clz', 'ctz'], FN2 = ['rol', 'ror', 'udiv', 'urem'];
function gen(w, d) {
  if (d <= 0 || R() < 0.2) {
    const r = R();
    if (r < 0.5) return { t: 'var', name: R() < 0.5 ? 'X' : 'Y' };
    const v = r < 0.8 ? BigInt(R.int(w + 4)) : R.bits(w);
    const raw = R() < 0.5 ? v.toString() : R() < 0.5 ? '0x' + v.toString(16).toUpperCase() : '0b' + v.toString(2);
    return { t: 'num', v, raw };
  }
  const r = R();
  if (r < 0.1) return { t: 'un', op: R() < 0.5 ? '~' : '-', x: gen(w, d - 1) };
  if (r < 0.2) return { t: 'fn', name: R.pick(FN1), args: [gen(w, d - 1)] };
  if (r < 0.32) { const name = R.pick(FN2); return { t: 'fn', name, args: [gen(w, d - 1), name.startsWith('ro') && R() < 0.6 ? (() => { const v = BigInt(R.int(2 * w + 2)); return { t: 'num', v, raw: v.toString() }; })() : gen(w, d - 1)] }; }
  const op = R.pick(BIN);
  const right = (op.startsWith('<') || op.startsWith('>')) && R() < 0.7 ? (() => { const v = BigInt(R.int(w + 4)); return { t: 'num', v, raw: v.toString() }; })() : gen(w, d - 1);
  return { t: 'bin', op, l: gen(w, d - 1), r: right };
}
const str = n => n.t === 'var' ? n.name : n.t === 'num' ? n.raw : n.t === 'un' ? n.op + '(' + str(n.x) + ')'
  : n.t === 'fn' ? n.name + '(' + n.args.map(str).join(', ') + ')' : '(' + str(n.l) + ' ' + n.op + ' ' + str(n.r) + ')';
function refSteps(Rf, node, env) {
  const steps = [];
  const ev = n => {
    if (n.t === 'var') return { v: env[n.name] };
    if (n.t === 'num') return { v: Rf.u(n.v), lit: n.v };
    if (n.t === 'un') {
      const x = ev(n.x);
      const st = n.op === '~' ? { v: Rf.u(~x.v), of: null } : { v: Rf.u(-x.v), of: (() => { const sv = -Rf.s(x.v); return sv < -Rf.H || sv > Rf.H - 1n ? { signedOverflow: true, unsignedOverflow: false } : null; })() };
      steps.push(st); return st;
    }
    if (n.t === 'fn') {
      const a = n.args.map(ev);
      const st = Rf.fn(n.name, a[0].v, a[1] && a[1].v);
      steps.push(st); return st;
    }
    const l = ev(n.l), r = ev(n.r);
    const cnt = r.lit !== undefined ? r.lit : r.v;
    const st = Rf.bin(n.op, l.v, r.v, cnt);
    if (st.move) st.move = cnt;
    steps.push(st); return st;
  };
  steps.value = ev(node).v;
  return steps;
}

function runPage(w, expr, env) {
  E.bitWidth = w;
  try { return E.evalAST(E.parseExpr(E.tokenize(expr)), { X: Number(env.X) | 0, Y: Number(env.Y) | 0 }); }
  catch (e) { return { err: e.message }; }
}
const randVal = w => R() < 0.15 ? R.pick([0n, 1n, (1n << BigInt(w)) - 1n, 1n << BigInt(w - 1), (1n << BigInt(w - 1)) - 1n]) : R.bits(w);

// 1. random expressions, every step
for (const w of W) {
  const Rf = ref(w);
  for (let it = 0; it < 2500 * N; it++) {
    const tree = gen(w, 1 + R.int(4)), expr = str(tree);
    const env = { X: randVal(w), Y: randVal(w) };
    let want; try { want = refSteps(Rf, tree, env); } catch (e) { if (e.message !== 'div0') throw e; want = null; }
    const got = runPage(w, expr, env);
    const ctx = () => `w=${w} X=${env.X} Y=${env.Y} ${expr}`;
    if (!want) { T.check('division by zero throws', !!got.err, ctx); continue; }
    if (got.err) { T.check('evaluates', false, () => ctx() + ' threw ' + got.err); continue; }
    T.eq('result', BigInt(E.toUnsigned(got.result)), want.value, ctx);
    T.eq('step values', got.steps.map(s => BigInt(E.toUnsigned(s.result))), want.map(s => s.v), ctx);
    T.eq('step count', got.steps.length, want.length, ctx);
    got.steps.forEach((s, i) => {
      const r = want[i]; if (!r) return;
      if ('of' in r) T.eq('overflow flags', s.overflow || null, r.of, () => `step ${i + 1} ${ctx()}`);
      if (r.move !== undefined) T.check('move record', !!s.move && BigInt(s.move.count) === r.move, () => `step ${i + 1} "${s.expr}" move ${JSON.stringify(s.move)} want count ${r.move} ${ctx()}`);
      else T.check('no move record', !s.move, () => `step ${i + 1} ${ctx()}`);
    });
  }
}
// moves named explicitly: the count each shift/rotate step carries
for (const [w, expr, op, count] of [[8, 'X << 3', '<<', 3], [8, 'X >> 9', '>>', 9], [8, 'X >>> (4 + 4)', '>>>', 8], [8, 'rol(X, 11)', 'rol', 3],
  [8, 'ror(X, -1)', 'ror', 7], [16, 'ror(X, 16)', 'ror', 0], [32, 'X << 31', '<<', 31], [4, 'rol(X, 5)', 'rol', 1], [8, '1 << (200 + 56)', '<<', 0]]) {
  const got = runPage(w, expr, { X: 0xA5n, Y: 0n });
  const mv = got.steps && got.steps.filter(s => s.move).pop();
  T.eq('move named', mv && { op: mv.move.op, count: mv.move.count }, { op, count }, `w=${w} ${expr}`);
}

// 2. overflow flags on + - * for every pair shape
for (const w of W) {
  const Rf = ref(w);
  for (let it = 0; it < 1500 * N; it++) {
    const a = randVal(w), b = randVal(w);
    for (const op of ['+', '-', '*']) {
      const got = runPage(w, 'X ' + op + ' Y', { X: a, Y: b });
      const want = Rf.bin(op, a, b).of || { signedOverflow: false, unsignedOverflow: false };
      const of = got.steps[got.steps.length - 1].overflow || { signedOverflow: false, unsignedOverflow: false };
      T.eq('overflow ' + op, [of.signedOverflow, of.unsignedOverflow], [want.signedOverflow, want.unsignedOverflow], `w=${w} ${a} ${op} ${b}`);
    }
  }
}

// 3. literals: past 2^53 the low bits must survive
for (const [lit, w, want] of [['0xFFFFFFFFFFFFFFFF', 32, 0xFFFFFFFFn], ['18446744073709551615', 32, 0xFFFFFFFFn], ['18446744073709551615', 8, 0xFFn],
  ['0x1FFFFFFFFFFFFF7', 8, 0xF7n], ['9007199254740993', 32, 1n], ['4294967296', 32, 0n], ['0xFFFFFFFF', 32, 0xFFFFFFFFn], ['-2147483648', 32, 0x80000000n],
  ['2147483648', 32, 0x80000000n], ['-1', 4, 0xFn], ['0b10000', 4, 0n], ['0o777', 8, 0xFFn], ['0b' + '1'.repeat(70), 16, 0xFFFFn]]) {
  E.bitWidth = w;
  T.eq('literal (parseValue)', BigInt(E.toUnsigned(E.parseValue(lit))), want, `${lit} @${w}`);
  const g = runPage(w, lit + ' + 0', { X: 0n, Y: 0n });
  T.eq('literal (expression)', g.err || BigInt(E.toUnsigned(g.result)), want, `${lit} @${w}`);
}
for (const w of W) for (let i = 0; i < 500 * N; i++) {   // random literals up to 100 bits, every radix
  const v = R.bits(1 + R.int(100)), radix = R.pick([2, 8, 10, 16]);
  const lit = { 2: '0b', 8: '0o', 10: '', 16: '0x' }[radix] + v.toString(radix);
  E.bitWidth = w;
  T.eq('literal random', BigInt(E.toUnsigned(E.parseValue(lit))), v & ((1n << BigInt(w)) - 1n), `${lit} @${w}`);
}

// 4. formatting and nextPow2
for (const w of W) {
  E.bitWidth = w;
  const M = (1n << BigInt(w)) - 1n;
  for (let i = 0; i < 3000 * N; i++) {
    const x = randVal(w), v = Number(x) | 0, s = x >= 1n << BigInt(w - 1) ? x - (1n << BigInt(w)) : x;
    T.eq('fmtHex', E.fmtHex(v), '0x' + x.toString(16).toUpperCase().padStart(w / 4, '0'));
    T.eq('fmtOct', E.fmtOct(v), '0o' + x.toString(8));
    T.eq('fmtBin', E.fmtBin(v), '0b' + x.toString(2).padStart(w, '0'));
    T.eq('fmtDec', E.fmtDec(v), s.toString());
    T.eq('fmtUnsigned', E.fmtUnsigned(v), x.toString());
    let np = 1n; while (np < x) np <<= 1n;
    const g = E.nextPow2(v);
    T.eq('nextPow2', g === null ? null : BigInt(g >>> 0), np > M ? null : np, `w=${w} ${x}`);
  }
}

// 5. sprint questions: the answer is the expression's value; shift counts stay 1..min(w-1, 7)
E.__ctx.__rand = R; E.__run('Math.random = __rand;');
for (const w of W) {
  const Rf = ref(w); E.bitWidth = w;
  for (let i = 0; i < 400 * N; i++) {
    E.newQuestion();
    const q = E.sprint.q, x = Rf.u(BigInt(q.x));
    const m = /^(.*?)(\d+)$/.exec(q.expr);
    let want;
    switch (q.expr.replace(/\d+/g, 'k')) {
      case 'X & (X - k)': want = x & Rf.u(x - 1n); break;
      case 'X & -X': want = x & Rf.u(-x); break;
      case 'popcount(X)': want = BigInt([...x.toString(2)].filter(c => c === '1').length); break;
      case '~X': want = Rf.u(~x); break;
      case 'X | (k << k)': want = x | (1n << BigInt(q.expr.match(/<< (\d+)/)[1])); break;
      case 'X & ~(k << k)': want = x & Rf.u(~(1n << BigInt(q.expr.match(/<< (\d+)/)[1]))); break;
      case 'X ^ (k << k)': want = x ^ (1n << BigInt(q.expr.match(/<< (\d+)/)[1])); break;
      case 'X >>> k': want = x >> BigInt(m[2]); T.check('sprint shift range', +m[2] >= 1 && +m[2] <= Math.min(w - 1, 7), q.expr); break;
      case 'X << k': want = Rf.u(x << BigInt(m[2])); T.check('sprint shift range', +m[2] >= 1 && +m[2] <= Math.min(w - 1, 7), q.expr); break;
      case 'ctz(X)': { let c = 0n, y = x; while (!(y & 1n)) { y >>= 1n; c++; } want = c; T.check('sprint nonzero', x !== 0n, q.expr); break; }
      default: T.check('sprint task known', false, q.expr); continue;
    }
    if (/<< \d+\)/.test(q.expr)) { const k = +q.expr.match(/<< (\d+)/)[1]; T.check('sprint bit range', k >= 0 && k < w, q.expr); }
    T.eq('sprint answer', BigInt(E.toUnsigned(q.answer)), want, () => `w=${w} X=${x} ${q.expr}`);
  }
}

T.done();
