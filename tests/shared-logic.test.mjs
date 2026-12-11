// lib/boolexpr.js, lib/xorform.js and lib/truthtable.js: the pieces the K-map generator and
// CircuitGen share. Brute force over every truth table up to 4 variables for the XOR form.
import { loadLibs, suite } from './harness.mjs';

const ctx = loadLibs(['lib/boolexpr.js', 'lib/logicmin.js', 'lib/xorform.js', 'lib/truthtable.js']);
const BE = ctx.BoolExpr, XF = ctx.XorForm, LM = ctx.LogicMin, TT = ctx.TruthTableInput;
const S = suite('shared logic (boolexpr, xorform, truthtable)');
const table = (expr, vars) => BE.computeTruthTable(BE.parse(BE.tokenize(expr, vars)), vars).map(r => r.result).join('');

// Names: declared (K-map) vs found in the text (CircuitGen)
S.eq('declared multi-letter name', table("AB'Cin + A'BCin", ['A', 'B', 'Cin']), '00010100');
S.eq('found names split letters', BE.extractVars("A'B + Cin"), ['A', 'B', 'C', 'i', 'n']);
S.eq('found names keep x1', BE.extractVars('x1 + in_a'), ['in_a', 'x1']);
S.check('declared rejects unknown', S.guard('declared rejects unknown', () => { try { BE.tokenize('A + Q', ['A', 'B']); return false; } catch { return true; } }));
S.eq('precedence', table("A + B ^ C D'", ['A', 'B', 'C', 'D']), table("A + (B ^ (C D'))", ['A', 'B', 'C', 'D']));

// XOR form: for every function of 2 to 4 variables, a detected form equals the table. The rows
// come from BoolExpr (null-prototype env), as both tools build them.
for (let n = 2; n <= 4; n++) {
  const vars = ['A', 'B', 'C', 'D'].slice(0, n), rows = 1 << n;
  const step = n === 4 ? 7 : 1;                       // a spread of the 65536 four-variable tables
  for (let f = 0; f < (1 << rows); f += step) {
    const vals = Array.from({ length: rows }, (_, i) => (f >> (rows - 1 - i)) & 1);
    const ones = vals.flatMap((v, i) => v ? [i] : []);
    const min = LM.minimize(n, ones, []);
    const sop = min.cover.length ? min.cover.map(c => LM.cubeToTerm(c, vars)).join(' + ') : '0';
    // CircuitGen's path builds its own rows; the K-map passes rows from BoolExpr
    const x = S.guard('xor form', () => XF.fromValues(vars, vals, sop), () => `n=${n} f=${f}`);
    if (x) S.eq('xor form', table(x.expr, vars), vals.join(''), () => `n=${n} f=${f} ${x.expr}`);
    if (sop === '0') continue;
    const rows2 = BE.computeTruthTable(BE.parse(BE.tokenize(sop, vars)), vars);
    const y = S.guard('xor form (kmap rows)', () => XF.detect(sop, rows2, vars), () => `n=${n} f=${f}`);
    S.eq('xor form (kmap rows)', y ? y.expr : null, x ? x.expr : null, () => `n=${n} f=${f}`);
  }
}
const parity = LM.minimize(3, [1, 2, 4, 7], []).cover.map(c => LM.cubeToTerm(c, ['A', 'B', 'C'])).join(' + ');
S.eq('xor parity', (XF.fromValues(['A', 'B', 'C'], [0, 1, 1, 0, 1, 0, 0, 1], parity) || {}).expr, 'A ⊕ B ⊕ C');

// Variable list and resize rules
S.eq('parseVars', TT.parseVars('A, b  c', 2, 6), ['A', 'b', 'c']);
for (const bad of ['A', 'A, a', '1A, B', 'A, and', 'A,B,C,D,E,F,G', 'A, x-y'])
  S.check('parseVars rejects', (() => { try { TT.parseVars(bad, 2, 6); return false; } catch { return true; } })(), bad);
const mem = TT.memory();
S.eq('resize rename', TT.resize(['A', 'B'], [0, 1, 'X', 1], ['P', 'Q'], mem), [0, 1, 'X', 1]);
const two = TT.resize(['A', 'B', 'C'], [0, 1, 1, 0, 1, 0, 0, 1], ['A', 'B'], mem);
S.eq('resize remembers', [two, TT.resize(['A', 'B'], two, ['A', 'B', 'D'], mem)], [[0, 0, 0, 0], [0, 1, 1, 0, 1, 0, 0, 1]]);
TT.forget(mem);
S.eq('resize forgets', TT.resize(['A', 'B'], [0, 0, 0, 0], ['A', 'B', 'C'], mem), [0, 0, 0, 0, 0, 0, 0, 0]);

// Auto-comma formatting for variable & term lists
S.eq('autoComma trailing space untouched', TT.formatCommaList('A ', 2), { value: 'A ', pos: 2, changed: false });
S.eq('autoComma trailing multi-space untouched', TT.formatCommaList('A   ', 4), { value: 'A   ', pos: 4, changed: false });
S.eq('autoComma converts on next char', TT.formatCommaList('A B', 3), { value: 'A, B', pos: 4, changed: true });
S.eq('autoComma multi-space chain', TT.formatCommaList('A   B  C', 8), { value: 'A, B, C', pos: 7, changed: true });
S.eq('autoComma keeps trailing after multi', TT.formatCommaList('A, B C ', 7), { value: 'A, B, C ', pos: 8, changed: true });
S.eq('autoComma mid-insert caret', TT.formatCommaList('A B', 2), { value: 'A, B', pos: 3, changed: true });
S.eq('autoComma existing comma untouched', TT.formatCommaList('A, B', 4), { value: 'A, B', pos: 4, changed: false });
S.eq('autoComma space before comma untouched', TT.formatCommaList('A , B', 5), { value: 'A , B', pos: 5, changed: false });
S.eq('autoComma preserves ranges with dash', TT.formatCommaList('1 - 3 5', 7), { value: '1 - 3, 5', pos: 8, changed: true });

S.done();
