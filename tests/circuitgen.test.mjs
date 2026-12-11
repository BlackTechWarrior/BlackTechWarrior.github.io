// circuitgen/index.html + lib/circuit.js: parser, truth table, Circuit.build (natural & 2-input),
// Circuit.evaluateNodes, Circuit.criticalPath, unit-delay hazard simulation, operator precedence,
// and regressions (_lit_1 ^ 1 is NOT _lit_1; __proto__ works as a variable name).
import { loadPage, rng, suite, FULL } from './harness.mjs';

const C = loadPage('circuitgen/index.html', {
  libs: ['lib/boolexpr.js', 'lib/logicmin.js', 'lib/circuit.js', 'lib/truthtable.js'],
  pick: 'BoolExpr.tokenize',
  exports: ['tokenize', 'parse', 'evaluate', 'extractVars', 'computeTruthTable', 'Circuit', 'parseVarList', 'resizeTruthTable', 'parseIndexList', 'synthesizeTruthTable'],
});

const S = suite('circuitgen');
const rand = rng(0xC12C01);

const VARS = ['A', 'B', 'C', 'D', 'x1', 'in_b'];
const OPS = {
  AND: ['\u00B7', '*', '&', '.', '&&', ' and '],
  OR: ['+', '|', '||', ' or '],
  XOR: ['^', '\u2295', ' xor '],
  NAND: ['%', '\u22BC', ' nand '],
  NOR: ['#', '\u22BD', ' nor '],
  XNOR: ['@', '\u2299', ' xnor '],
};
const BIN = ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR'];

function gen(d) {
  if (d <= 0 || rand() < 0.25) {
    if (rand() < 0.06) return { op: 'LIT', v: rand.int(2) };
    return { op: 'VAR', n: rand.pick(VARS) };
  }
  if (rand() < 0.2) return { op: 'NOT', x: gen(d - 1) };
  return { op: rand.pick(BIN), l: gen(d - 1), r: gen(d - 1) };
}

function toStr(t) {
  if (t.op === 'VAR') return t.n;
  if (t.op === 'LIT') return String(t.v);
  if (t.op === 'NOT') {
    const k = rand.int(4);
    if (k === 0) return `(${toStr(t.x)})'`;
    if (k === 1) return `!(${toStr(t.x)})`;
    if (k === 2) return `~(${toStr(t.x)})`;
    return `not (${toStr(t.x)})`;
  }
  return `(${toStr(t.l)} ${rand.pick(OPS[t.op])} ${toStr(t.r)})`;
}

function refEval(t, env) {
  if (t.op === 'VAR') return env[t.n.toLowerCase()];
  if (t.op === 'LIT') return t.v;
  if (t.op === 'NOT') return 1 - refEval(t.x, env);
  const x = refEval(t.l, env), y = refEval(t.r, env);
  return { AND: x & y, OR: x | y, XOR: x ^ y, NAND: 1 - (x & y), NOR: 1 - (x | y), XNOR: 1 - (x ^ y) }[t.op];
}

function refDepth(c) {
  const by = {};
  c.nodes.forEach(n => { by[n.id] = n; });
  const memo = {};
  const depth = id => (id in memo ? memo[id] : (memo[id] = by[id].type === 'INPUT' ? 0 : 1 + Math.max(...by[id].inputs.map(depth))));
  const cnt = {};
  const paths = id => {
    if (id in cnt) return cnt[id];
    const n = by[id];
    if (n.type === 'INPUT') return (cnt[id] = 1);
    return (cnt[id] = n.inputs.filter(i => depth(i) === depth(id) - 1).reduce((s, i) => s + paths(i), 0));
  };
  return { d: depth(c.outputId), p: paths(c.outputId), by, depth };
}

// ── Random ASTs: parser, truth table, Circuit.build (natural & two), criticalPath ──
const exprCount = FULL ? 4000 : 400;
for (let it = 0; it < exprCount; it++) {
  const t = gen(rand.range(1, 5));
  const s = toStr(t);
  const ast = S.guard('parse', () => C.parse(C.tokenize(s)), () => s);
  if (!ast) continue;
  const vars = C.extractVars(s);
  const tt = C.computeTruthTable(ast, vars);
  for (const mode of ['natural', 'two']) {
    const circ = C.Circuit.build(ast, mode);
    for (const row of tt) {
      const lowerEnv = {};
      for (const k in row.env) lowerEnv[k.toLowerCase()] = row.env[k];
      const want = refEval(t, lowerEnv);
      S.eq('truth table', row.result, want, () => `${s} ${JSON.stringify(row.env)}`);
      const got = C.Circuit.evaluateNodes(circ, row.env)[circ.outputId];
      S.eq(`circuit ${mode}`, got, want, () => `${s} ${JSON.stringify(row.env)}`);
    }
    const md = refDepth(circ);
    const cp = C.Circuit.criticalPath(circ);
    S.check('criticalPath', cp.delays === md.d && cp.paths === md.p && cp.ids.length === md.d + 1, () => `${s} got=${JSON.stringify(cp)} want d=${md.d} p=${md.p}`);
    let chainOk = true;
    for (let i = 1; i < cp.ids.length; i++) {
      if (!md.by[cp.ids[i]].inputs.includes(cp.ids[i - 1])) { chainOk = false; break; }
    }
    S.check('criticalPath chain', chainOk, () => s);
    let shapeOk = true;
    for (const n of circ.nodes) {
      if (n.type === 'INPUT') continue;
      if (mode === 'two' && n.inputs.length > 2 && n.type !== 'NOT') shapeOk = false;
      if (n.inputs.length > 5) shapeOk = false;
      if (n.depth !== md.depth(n.id)) shapeOk = false;
    }
    S.check('gate fan-in & depth', shapeOk, () => `${mode} ${s}`);
    S.eq('gateCount', circ.gateCount, circ.nodes.filter(n => n.type !== 'INPUT').length, () => s);
  }
}

// ── Operator precedence without parentheses ──
const prec = [
  ['A + B C', (A, B, C) => A | (B & C)],
  ['A ^ B + C', (A, B, C) => (A ^ B) | C],
  ['A + B ^ C', (A, B, C) => A | (B ^ C)],
  ["A'B", (A, B) => (1 - A) & B],
  ['!A B', (A, B) => (1 - A) & B],
  ['A % B C', (A, B, C) => (1 - (A & B)) & C],
  ['A # B # C', (A, B, C) => 1 - ((1 - (A | B)) | C)],
  ['A @ B @ C', (A, B, C) => (1 - (A ^ B)) === C ? 1 : 0],
  ["(A+B)'", (A, B) => 1 - (A | B)],
  ["AB'", (A, B) => A & (1 - B)],
  ["A''", (A) => A],
  ['A + 1', () => 1],
  ['0 nand 0', () => 1],
];
for (const [e, fn] of prec) {
  const ast = C.parse(C.tokenize(e));
  for (let i = 0; i < 8; i++) {
    const A = (i >> 2) & 1, B = (i >> 1) & 1, Cv = i & 1;
    const env = { A, B, C: Cv };
    const want = fn(A, B, Cv);
    S.eq('precedence eval', C.evaluate(ast, env), want, () => `${e} ${JSON.stringify(env)}`);
    for (const m of ['natural', 'two']) {
      const circ = C.Circuit.build(ast, m);
      S.eq('precedence circuit', C.Circuit.evaluateNodes(circ, env)[circ.outputId], want, () => `${m} ${e}`);
    }
  }
}

// ── Regressions: literal collision (_lit_1 ^ 1) and Object.prototype names (__proto__, toString_1) ──
for (const [expr, fn] of [
  ['_lit_1 ^ 1', x => x ^ 1],
  ['1 ^ _lit_1', x => 1 ^ x],
  ['_lit_0 # 0', x => 1 - (x | 0)],
  ['_lit_1 & 1', x => x & 1],
  ['_lit_1 + 0', x => x | 0],
]) {
  const ast = C.parse(C.tokenize(expr));
  const vars = C.extractVars(expr);
  const circ = C.Circuit.build(ast, 'natural');
  const vname = vars[0];
  for (const x of [0, 1]) {
    const env = Object.assign(Object.create(null), { [vname]: x });
    S.eq('regression _lit eval', C.evaluate(ast, env), fn(x), () => `${expr} x=${x}`);
    S.eq('regression _lit circuit', C.Circuit.evaluateNodes(circ, env)[circ.outputId], fn(x), () => `${expr} x=${x}`);
  }
}

for (const expr of ['__proto__ + A', 'toString_1 & A']) {
  const ast = C.parse(C.tokenize(expr));
  const vars = C.extractVars(expr);
  const circ = C.Circuit.build(ast, 'natural');
  const tt = C.computeTruthTable(ast, vars);
  S.eq('regression proto rows', tt.length, 4, () => expr);
  for (const row of tt) {
    const a = row.env.A;
    const b = expr.startsWith('__proto__') ? row.env.__proto__ : row.env.toString_1;
    const want = expr.includes('+') ? (a | b) : (a & b);
    S.eq('regression proto table', row.result, want, () => expr);
    S.eq('regression proto circuit', C.Circuit.evaluateNodes(circ, row.env)[circ.outputId], want, () => expr);
  }
}

// ── Unit-delay simulation settles and detects static-1 / static-0 hazards ──
function simUnitDelay(expr, oldEnv, newEnv, mode = 'natural') {
  const circ = C.Circuit.build(C.parse(C.tokenize(expr)), mode);
  const byId = {};
  circ.nodes.forEach(n => { byId[n.id] = n; });
  const prev = C.Circuit.evaluateNodes(circ, oldEnv);
  const target = C.Circuit.evaluateNodes(circ, newEnv);
  let cur = Object.assign({}, prev);
  circ.nodes.forEach(n => { if (n.type === 'INPUT') cur[n.id] = target[n.id]; });
  const seq = [prev[circ.outputId], cur[circ.outputId]];
  const maxDepth = byId[circ.outputId].depth;
  for (let t = 1; t <= maxDepth; t++) {
    const next = {};
    circ.nodes.forEach(n => {
      if (n.type === 'INPUT') { next[n.id] = cur[n.id]; return; }
      const ins = n.inputs.map(i => cur[i]);
      const and = ins.every(Boolean), or = ins.some(Boolean), par = ins.reduce((a, x) => a ^ x, 0);
      next[n.id] = { NOT: ins[0] ? 0 : 1, AND: +and, NAND: +!and, OR: +or, NOR: +!or, XOR: par, XNOR: par ^ 1 }[n.type];
    });
    seq.push(next[circ.outputId]);
    cur = next;
  }
  const settled = circ.nodes.every(n => cur[n.id] === target[n.id]);
  return { seq: seq.join(''), settled };
}

S.check('static-1 hazard', /10+1/.test(simUnitDelay("A B + A' C", { A: 1, B: 1, C: 1 }, { A: 0, B: 1, C: 1 }).seq));
S.check('consensus removes hazard', !/0/.test(simUnitDelay("A B + A' C + B C", { A: 1, B: 1, C: 1 }, { A: 0, B: 1, C: 1 }).seq));
S.check('static-0 hazard', /01+0/.test(simUnitDelay("(A+B)(A'+C)", { A: 0, B: 0, C: 0 }, { A: 1, B: 0, C: 0 }).seq));

const settleRuns = FULL ? 2000 : 200;
const settleExprs = ["A B + A' C", "(A^B)'(C+D)'", 'A % B % C # D', "A B C D + A' B' + C @ D"];
for (let i = 0; i < settleRuns; i++) {
  const o = {}, n = {};
  for (const v of 'ABCD') { o[v] = rand.int(2); n[v] = rand.int(2); }
  const ex = settleExprs[i % settleExprs.length];
  S.check('sim settles', simUnitDelay(ex, o, n, 'natural').settled && simUnitDelay(ex, o, n, 'two').settled, () => ex);
}

// ── Truth table input mode: variable parsing, resizing, synthesis, and circuit equivalence ──
S.eq('parseVarList basic', C.parseVarList('A, B, C'), ['A', 'B', 'C']);
S.eq('parseVarList spaces', C.parseVarList('x1 in_a  clk'), ['x1', 'in_a', 'clk']);
S.check('parseVarList rejects >6', (() => { try { C.parseVarList('A,B,C,D,E,F,G'); return false; } catch { return true; } })());
S.check('parseVarList rejects dup', (() => { try { C.parseVarList('A, a'); return false; } catch { return true; } })());
S.check('parseVarList rejects keyword', (() => { try { C.parseVarList('A, and'); return false; } catch { return true; } })());

// Adding or removing a variable starts a fresh all-0 table
C.__run('TruthTableInput.forget(ttMemory)');
S.eq('resize add var', C.resizeTruthTable(['A', 'B'], [0, 0, 0, 1], ['A', 'B', 'C']), [0, 0, 0, 0, 0, 0, 0, 0]);
C.__run('TruthTableInput.forget(ttMemory)');   // each case starts with nothing remembered
S.eq('resize drop var', C.resizeTruthTable(['A', 'B', 'C'], [0, 1, 0, 1, 1, 0, 'X', 1], ['A', 'B']), [0, 0, 0, 0]);
// Renaming (same count) keeps the table row for row, including a reorder or a partial rename
S.eq('resize rename same count', C.resizeTruthTable(['A', 'B'], [0, 1, 'X', 1], ['X', 'Y']), [0, 1, 'X', 1]);
S.check('resize remembers a size', (() => {
  C.__run('TruthTableInput.forget(ttMemory)');
  const filled = [0, 1, 1, 0, 1, 0, 0, 1];
  const two = C.resizeTruthTable(['A', 'B', 'C'], filled, ['A', 'B']);        // backspace C
  const back = C.resizeTruthTable(['A', 'B'], two, ['A', 'B', 'D']);          // type D
  C.__run('TruthTableInput.forget(ttMemory)');
  return two.join() === '0,0,0,0' && back.join() === filled.join();
})());
S.eq('resize partial rename', C.resizeTruthTable(['A', 'B'], [0, 1, 'X', 1], ['A', 'Z']), [0, 1, 'X', 1]);
// Index list parser handles lists & ranges
S.eq('parseIndexList', C.parseIndexList('1, 3-5, 7, 99', 8), [1, 3, 4, 5, 7]);

// Random truth tables (1 to 4 variables with 0, 1, X): synthesized circuit matches every care row
const ttCases = FULL ? 800 : 120;
for (let it = 0; it < ttCases; it++) {
  const n = rand.range(1, 5);
  const vars = ['A', 'B', 'C', 'D', 'E'].slice(0, n);
  const rows = 1 << n;
  const vals = Array.from({ length: rows }, () => {
    const r = rand();
    return r < 0.45 ? 0 : r < 0.85 ? 1 : 'X';
  });
  const synth = C.synthesizeTruthTable(vars, vals);
  for (const mode of ['natural', 'two']) {
    const circ = C.Circuit.build(synth.ast, mode);
    for (let i = 0; i < rows; i++) {
      if (vals[i] === 'X') continue;
      const env = Object.create(null);
      vars.forEach((v, j) => { env[v] = (i >> (n - 1 - j)) & 1; });
      const got = C.Circuit.evaluateNodes(circ, env)[circ.outputId];
      S.eq(`tt synth ${mode}`, got, vals[i], () => `vars=${vars} vals=${vals.join(',')} sop=${synth.sopExpr} row=${i}`);
    }
  }
}
// Constant 0 and constant 1 edge cases
S.eq('tt all zero', C.synthesizeTruthTable(['A', 'B'], [0, 0, 0, 0]).sopExpr, '0');
S.eq('tt all one', C.synthesizeTruthTable(['A', 'B'], [1, 1, 1, 1]).sopExpr, '1');
S.eq('tt one + dc', C.synthesizeTruthTable(['A', 'B'], [1, 'X', 'X', 'X']).sopExpr, '1');
S.eq('tt zero + dc', C.synthesizeTruthTable(['A', 'B'], [0, 'X', 0, 'X']).sopExpr, '0');

S.done();
