/* ================================================================
   XOR form — /lib/xorform.js
   Used by /kmap/ (the "Simplified form" under the SOP) and /circuitgen/ (drawing a truth
   table with XOR gates). Pairs of SOP terms that differ in exactly two opposite-polarity
   literals merge into an XOR (or XNOR), repeatedly; the result is checked against the truth
   table and kept only when it is shorter than the SOP. Display reads in variable order.
   ================================================================ */
(function (global) {
  'use strict';

  function detectXORFromSOP(sopExpr, truthTable, varNames) {
    if (!sopExpr || sopExpr === "0" || sopExpr === "1") return null;
    const n = varNames.length;
    if (n < 2 || n > 6) return null;

    // Factor: { atom: string, neg: boolean }
    // Term: array of Factors (ANDed)
    // Expression: array of Terms (ORed)

    // Step 1: Parse SOP into structured terms
    function parseSOPToTerms(sop) {
      const termStrs = sop.split(" + ");
      return termStrs.map(ts => {
        if (ts === "1") return [];
        const lits = ts.split("\u00b7");
        return lits.map(lit => {
          if (lit.endsWith("'")) return { atom: lit.slice(0, -1), neg: true };
          return { atom: lit, neg: false };
        });
      });
    }

    // Step 2 & 3: Pairwise XOR/XNOR scan with recursion
    function getAtomNames(term) {
      return term.map(f => f.atom).sort();
    }

    function atomKey(term) {
      return getAtomNames(term).join(",");
    }

    function tryXORMerge(terms) {
      for (let i = 0; i < terms.length; i++) {
        for (let j = i + 1; j < terms.length; j++) {
          const t1 = terms[i], t2 = terms[j];
          if (t1.length !== t2.length || t1.length < 1) continue;
          if (atomKey(t1) !== atomKey(t2)) continue;

          const map1 = {};
          t1.forEach(f => { map1[f.atom] = f.neg; });
          const map2 = {};
          t2.forEach(f => { map2[f.atom] = f.neg; });

          const diffAtoms = [];
          const sameAtoms = [];
          for (const atom of getAtomNames(t1)) {
            if (map1[atom] !== map2[atom]) {
              diffAtoms.push(atom);
            } else {
              sameAtoms.push(atom);
            }
          }

          if (diffAtoms.length !== 2) continue;

          const [p, q] = diffAtoms;
          const p1neg = map1[p], q1neg = map1[q];

          // XOR: polarities opposite within each term (P\u00b7Q' + P'\u00b7Q)
          const isXOR = (p1neg !== q1neg);
          // XNOR: polarities same within each term (P\u00b7Q + P'\u00b7Q')
          const isXNOR = (p1neg === q1neg);

          if (!isXOR && !isXNOR) continue;

          const xorAtom = "(" + p + "\u2295" + q + ")";
          const newFactor = { atom: xorAtom, neg: isXNOR };
          const commonFactors = sameAtoms.map(a => ({ atom: a, neg: map1[a] }));
          const newTerm = [...commonFactors, newFactor];

          const newTerms = terms.filter((_, idx) => idx !== i && idx !== j);
          newTerms.push(newTerm);
          return { terms: newTerms, changed: true };
        }
      }
      return { terms, changed: false };
    }

    function reduceXOR(terms) {
      let changed = true;
      while (changed) {
        const result = tryXORMerge(terms);
        terms = result.terms;
        changed = result.changed;
      }
      return terms;
    }

    // Step 4: Verify against truth table
    function evalAtom(atom, env) {
      if (Object.prototype.hasOwnProperty.call(env, atom)) return env[atom];
      if (atom.startsWith("(") && atom.endsWith(")")) {
        const inner = atom.slice(1, -1);
        let depth = 0;
        for (let k = 0; k < inner.length; k++) {
          if (inner[k] === '(') depth++;
          else if (inner[k] === ')') depth--;
          else if (inner[k] === '\u2295' && depth === 0) {
            const left = inner.slice(0, k);
            const right = inner.slice(k + 1);
            return evalAtom(left, env) ^ evalAtom(right, env);
          }
        }
      }
      return env[atom] || 0;
    }

    function evalFactor(factor, env) {
      const val = evalAtom(factor.atom, env);
      return factor.neg ? (1 - val) : val;
    }

    function evalTerms(terms, env) {
      for (const term of terms) {
        if (term.length === 0) return 1;
        let allTrue = true;
        for (const factor of term) {
          if (evalFactor(factor, env) === 0) { allTrue = false; break; }
        }
        if (allTrue) return 1;
      }
      return 0;
    }

    function verifyAgainstTruthTable(terms) {
      for (const row of truthTable) {
        if (row.result === "X") continue;
        const computed = evalTerms(terms, row.env);
        if (computed !== row.result) return false;
      }
      return true;
    }

    // Step 5: Format and compare
    // XOR is associative and commutative, so a nest of them reads flat and in variable order: (B⊕C)⊕A → (A ⊕ B ⊕ C)
    const varRank = (x) => { const i = varNames.indexOf(x); return i < 0 ? 99 : i; };
    function xorOperands(atom) {
      if (!(atom.startsWith("(") && atom.endsWith(")"))) return [atom];
      const inner = atom.slice(1, -1);
      let depth = 0;
      for (let k = 0; k < inner.length; k++) {
        if (inner[k] === '(') depth++;
        else if (inner[k] === ')') depth--;
        else if (inner[k] === '\u2295' && depth === 0) return [...xorOperands(inner.slice(0, k)), ...xorOperands(inner.slice(k + 1))];
      }
      return [atom];
    }
    function atomDisplay(atom) {
      const ops = xorOperands(atom);
      if (ops.length < 2) return atom;
      return "(" + ops.sort((a, b) => varRank(a) - varRank(b)).join(" \u2295 ") + ")";
    }
    function factorToString(f) {
      if (f.neg) return atomDisplay(f.atom) + "'";
      return atomDisplay(f.atom);
    }

    function termToString(term) {
      if (term.length === 0) return "1";
      return term.map(factorToString).join(" \u00b7 ");
    }

    function exprToString(terms) {
      if (terms.length === 0) return "0";
      return terms.map(termToString).join(" + ");
    }

    function isTopLevelXNOR(terms) {
      if (terms.length !== 1 || terms[0].length !== 1) return false;
      const f = terms[0][0];
      return f.neg && f.atom.startsWith("(") && f.atom.includes("\u2295");
    }

    function formatDisplay(terms) {
      if (isTopLevelXNOR(terms)) {
        // The complement applies to the outermost XOR: find it with the same depth scan
        // the Verilog path uses, and write that one as XNOR
        const inner = terms[0][0].atom.slice(1, -1);
        let depth = 0;
        for (let k = 0; k < inner.length; k++) {
          if (inner[k] === '(') depth++;
          else if (inner[k] === ')') depth--;
          else if (inner[k] === '\u2295' && depth === 0) {
            // the side holding the earliest variable goes first
            const sides = [inner.slice(0, k), inner.slice(k + 1)].map(atomDisplay)
              .sort((a, b) => varRank(a.replace(/[()]/g, '').split(' ')[0]) - varRank(b.replace(/[()]/g, '').split(' ')[0]));
            return sides.join(" \u2299 ");
          }
        }
        return atomDisplay(terms[0][0].atom);
      }
      let s = exprToString(terms);
      // a lone XOR needs no outer parentheses
      if (terms.length === 1 && terms[0].length === 1 && !terms[0][0].neg && s.startsWith("(") && s.endsWith(")") && xorOperands(terms[0][0].atom).length > 1) s = s.slice(1, -1);
      return s;
    }

    // Verilog generation
    function atomToVerilog(atom) {
      if (atom.startsWith("(") && atom.endsWith(")")) {
        const inner = atom.slice(1, -1);
        let depth = 0;
        for (let k = 0; k < inner.length; k++) {
          if (inner[k] === '(') depth++;
          else if (inner[k] === ')') depth--;
          else if (inner[k] === '\u2295' && depth === 0) {
            const left = inner.slice(0, k);
            const right = inner.slice(k + 1);
            return "(" + atomToVerilog(left) + " ^ " + atomToVerilog(right) + ")";
          }
        }
      }
      return atom;
    }

    function factorToVerilog(f) {
      let s = atomToVerilog(f.atom);
      if (f.neg) s = "~" + s;
      return s;
    }

    function termToVerilog(term) {
      if (term.length === 0) return "1'b1";
      const parts = term.map(factorToVerilog);
      if (parts.length === 1) return parts[0];
      return "(" + parts.join(" & ") + ")";
    }

    function exprToVerilog(terms) {
      if (terms.length === 0) return "1'b0";
      if (isTopLevelXNOR(terms)) {
        const inner = terms[0][0].atom.slice(1, -1);
        let depth = 0;
        for (let k = 0; k < inner.length; k++) {
          if (inner[k] === '(') depth++;
          else if (inner[k] === ')') depth--;
          else if (inner[k] === '\u2295' && depth === 0) {
            const left = inner.slice(0, k);
            const right = inner.slice(k + 1);
            return atomToVerilog(left) + " ~^ " + atomToVerilog(right);
          }
        }
      }
      const vTerms = terms.map(termToVerilog);
      if (vTerms.length === 1) return vTerms[0];
      return vTerms.join(" | ");
    }

    // VHDL generation
    function atomToVHDL(atom) {
      if (atom.startsWith("(") && atom.endsWith(")")) {
        const inner = atom.slice(1, -1);
        let depth = 0;
        for (let k = 0; k < inner.length; k++) {
          if (inner[k] === '(') depth++;
          else if (inner[k] === ')') depth--;
          else if (inner[k] === '\u2295' && depth === 0) {
            const left = inner.slice(0, k);
            const right = inner.slice(k + 1);
            return "(" + atomToVHDL(left) + " xor " + atomToVHDL(right) + ")";
          }
        }
      }
      return atom;
    }

    function factorToVHDL(f) {
      let s = atomToVHDL(f.atom);
      if (f.neg) s = "(not " + s + ")";
      return s;
    }

    function termToVHDL(term) {
      if (term.length === 0) return "'1'";
      const parts = term.map(factorToVHDL);
      if (parts.length === 1) return parts[0];
      return "(" + parts.join(" and ") + ")";
    }

    function exprToVHDL(terms) {
      if (terms.length === 0) return "'0'";
      if (isTopLevelXNOR(terms)) {
        const inner = terms[0][0].atom.slice(1, -1);
        let depth = 0;
        for (let k = 0; k < inner.length; k++) {
          if (inner[k] === '(') depth++;
          else if (inner[k] === ')') depth--;
          else if (inner[k] === '\u2295' && depth === 0) {
            const left = inner.slice(0, k);
            const right = inner.slice(k + 1);
            return atomToVHDL(left) + " xnor " + atomToVHDL(right);
          }
        }
      }
      const vTerms = terms.map(termToVHDL);
      if (vTerms.length === 1) return vTerms[0];
      return vTerms.join(" or ");
    }

    // Main logic
    const parsed = parseSOPToTerms(sopExpr);
    const reduced = reduceXOR(parsed);

    const hasXOR = reduced.some(term => term.some(f => f.atom.includes("\u2295")));
    if (!hasXOR) return null;

    if (!verifyAgainstTruthTable(reduced)) return null;

    const xorStr = formatDisplay(reduced);
    if (xorStr.length >= sopExpr.length) return null;

    const verilogExpr = exprToVerilog(reduced);
    const vhdlExpr = exprToVHDL(reduced);

    return {
      expr: xorStr,
      verilogExpr: "assign F = " + verilogExpr + ";",
      vhdlExpr: "F <= " + vhdlExpr + ";"
    };
  }

  // From a list of output values indexed by minterm (variable 0 is the most significant bit),
  // the way CircuitGen's truth table and LogicMin number rows
  function fromValues(varNames, values, sopExpr) {
    const n = varNames.length;
    const truthTable = values.map((result, i) => {
      const env = {};
      varNames.forEach((v, j) => { env[v] = (i >> (n - 1 - j)) & 1; });
      return { env, result };
    });
    return detectXORFromSOP(sopExpr, truthTable, varNames);
  }

  global.XorForm = { detect: detectXORFromSOP, fromValues };
})(typeof window !== 'undefined' ? window : globalThis);
