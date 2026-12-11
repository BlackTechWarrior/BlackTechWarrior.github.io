/* ================================================================
   Boolean expressions — /lib/boolexpr.js
   Used by /kmap/ and /circuitgen/: one tokenizer, parser and evaluator, so both tools accept
   the same operators and give the same errors.
   Operators: NOT ' ! ~ ¬ (and postfix ' ’ ′), AND · * & . && ⋅ ∧, OR + | || ∨, XOR ^ ⊕ ⊻,
   NAND % ⊼, NOR # ⊽, XNOR @ ⊙, and the words not/and/or/nand/nor/xor/xnor. Precedence, low
   to high: OR/NOR, XOR/XNOR, AND/NAND (an operand right after another is an implicit AND), NOT.
   Names, two modes:
   - tokenize(expr, varNames): names come from the declared list (the K-map's Variables
     field). A word that isn't a declared name splits into declared names: with A, B, Cin
     declared, ABCin is A·B·Cin. Anything else is an error.
   - tokenize(expr): names are found in the text (CircuitGen). A word with a digit or an
     underscore (x1, in_a) is one name; a word of letters only is single-letter names side
     by side, so AB + CD is A·B + C·D. Names ignore case; the first spelling seen is shown.
   ================================================================ */
(function (global) {
  'use strict';

  var TOKEN = {
    LPAREN: '(', RPAREN: ')',
    NOT: 'NOT', AND: 'AND', OR: 'OR',
    NAND: 'NAND', NOR: 'NOR', XOR: 'XOR', XNOR: 'XNOR',
    VAR: 'VAR', LITERAL: 'LITERAL',
  };
  var SYMBOLS = {
    "'": TOKEN.NOT, '!': TOKEN.NOT, '~': TOKEN.NOT,
    '·': TOKEN.AND, '*': TOKEN.AND, '&': TOKEN.AND, '.': TOKEN.AND, '&&': TOKEN.AND,
    '+': TOKEN.OR, '|': TOKEN.OR, '||': TOKEN.OR,
    '⊕': TOKEN.XOR, '^': TOKEN.XOR,
    '⊼': TOKEN.NAND, '%': TOKEN.NAND,
    '@': TOKEN.XNOR, '⊙': TOKEN.XNOR,
    '#': TOKEN.NOR, '⊽': TOKEN.NOR,
    '¬': TOKEN.NOT, '⋅': TOKEN.AND, '∧': TOKEN.AND,
    '∨': TOKEN.OR, '⊻': TOKEN.XOR,
  };
  // Postfix NOT: apostrophe, the curly quote phones substitute for it, and the prime sign
  var POSTFIX_NOT = "'’′";
  var KEYWORDS = { not: TOKEN.NOT, and: TOKEN.AND, or: TOKEN.OR, nand: TOKEN.NAND, nor: TOKEN.NOR, xor: TOKEN.XOR, xnor: TOKEN.XNOR };
  var hasKeyword = function (w) { return Object.prototype.hasOwnProperty.call(KEYWORDS, w); };

  function isAlpha(ch) { return /[a-zA-Z_]/.test(ch); }
  function isAlnum(ch) { return /[a-zA-Z0-9_]/.test(ch); }

  // Split a word like "AB" into declared names (A, B) for implicit AND; null if it can't be
  function splitIntoVars(word, varNames) {
    var lower = word.toLowerCase();
    var names = varNames.slice().sort(function (a, b) { return b.length - a.length; });
    var memo = {};
    function from(i) {
      if (i === lower.length) return [];
      if (i in memo) return memo[i];
      memo[i] = null;
      for (var k = 0; k < names.length; k++) {
        var v = names[k];
        if (lower.startsWith(v.toLowerCase(), i)) {
          var rest = from(i + v.length);
          if (rest) return (memo[i] = [v].concat(rest));
        }
      }
      return null;
    }
    return from(0);
  }

  // Tokens carry pos, the 1-based character position, for error messages
  function tokenize(expr, varNames) {
    var declared = Array.isArray(varNames);
    var tokens = [], i = 0, s = expr, spelling = new Map();
    function name(text) {
      var k = text.toLowerCase();
      if (!spelling.has(k)) spelling.set(k, text);
      return spelling.get(k);
    }
    function push(type, text, extra) { tokens.push(Object.assign({ type: type, text: text, pos: i + 1 }, extra || {})); }
    while (i < s.length) {
      var ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '(') { push(TOKEN.LPAREN, ch); i++; continue; }
      if (ch === ')') { push(TOKEN.RPAREN, ch); i++; continue; }
      if (POSTFIX_NOT.includes(ch)) { push(TOKEN.NOT, ch, { postfix: true }); i++; continue; }
      var two = s.substr(i, 2);
      if (two.length === 2 && SYMBOLS[two]) { push(SYMBOLS[two], two); i += 2; continue; }
      if (SYMBOLS[ch]) { push(SYMBOLS[ch], ch); i++; continue; }
      if (/[0-9]/.test(ch)) {
        var j = i;
        while (j < s.length && isAlnum(s[j])) j++;
        var num = s.slice(i, j);
        if (num !== '0' && num !== '1') throw new Error('"' + num + '" at position ' + (i + 1) + ' is not a constant. Only 0 and 1 are allowed, and names can\'t start with a digit.');
        push(TOKEN.LITERAL, num, { value: parseInt(num, 10) });
        i = j; continue;
      }
      if (isAlpha(ch)) {
        var j2 = i;
        while (j2 < s.length && isAlnum(s[j2])) j2++;
        var word = s.slice(i, j2), lower = word.toLowerCase();
        if (declared) {
          var exact = varNames.find(function (v) { return v.toLowerCase() === lower; });
          if (exact) push(TOKEN.VAR, word, { name: exact });
          else if (hasKeyword(lower)) push(KEYWORDS[lower], word);
          else {
            // Juxtaposed names multiply: AB means A·B
            var parts = splitIntoVars(word, varNames);
            if (!parts) throw new Error('Unknown variable "' + word + '" at position ' + (i + 1) + '. Declare it in the variables list.');
            var at = i;
            parts.forEach(function (v) {
              tokens.push({ type: TOKEN.VAR, text: s.substr(at, v.length), pos: at + 1, name: v });
              at += v.length;
            });
          }
        } else if (hasKeyword(lower)) {
          push(KEYWORDS[lower], word);
        } else if (word.length > 1 && /^[a-zA-Z]+$/.test(word)) {
          // Letters side by side multiply: AB means A·B
          for (var k = 0; k < word.length; k++) {
            tokens.push({ type: TOKEN.VAR, text: word[k], pos: i + k + 1, name: name(word[k]) });
          }
        } else {
          push(TOKEN.VAR, word, { name: name(word) });
        }
        i = j2; continue;
      }
      throw new Error('Unexpected character "' + ch + '" at position ' + (i + 1));
    }
    return tokens;
  }

  // The names an expression uses, A to Z (found-names mode)
  function extractVars(expr) {
    var seen = new Map();
    tokenize(expr).forEach(function (t) { if (t.type === TOKEN.VAR && !seen.has(t.name.toLowerCase())) seen.set(t.name.toLowerCase(), t.name); });
    return Array.from(seen.values()).sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0; });
  }

  function parse(tokens) {
    var pos = 0;
    function peek() { return pos < tokens.length ? tokens[pos] : null; }
    function advance() { return tokens[pos++]; }
    function parseOr() {
      var left = parseXor();
      while (peek() && (peek().type === TOKEN.OR || peek().type === TOKEN.NOR)) { var op = advance().type; left = { op: op, left: left, right: parseXor() }; }
      return left;
    }
    function parseXor() {
      var left = parseAnd();
      while (peek() && (peek().type === TOKEN.XOR || peek().type === TOKEN.XNOR)) { var op = advance().type; left = { op: op, left: left, right: parseAnd() }; }
      return left;
    }
    // An operand right after another one is an implicit AND: A'B, A B, (A+B)(C+D)
    function startsOperand(t) {
      return t && (t.type === TOKEN.VAR || t.type === TOKEN.LITERAL || t.type === TOKEN.LPAREN || (t.type === TOKEN.NOT && !t.postfix));
    }
    function parseAnd() {
      var left = parseUnary();
      for (;;) {
        var t = peek();
        if (t && (t.type === TOKEN.AND || t.type === TOKEN.NAND)) { advance(); left = { op: t.type, left: left, right: parseUnary() }; }
        else if (startsOperand(t)) left = { op: TOKEN.AND, left: left, right: parseUnary() };
        else break;
      }
      return left;
    }
    function parseUnary() {
      if (peek() && peek().type === TOKEN.NOT && !peek().postfix) { advance(); return { op: TOKEN.NOT, operand: parseUnary() }; }
      return parsePostfix();
    }
    function parsePostfix() {
      var node = parseAtom();
      while (peek() && peek().type === TOKEN.NOT && peek().postfix) { advance(); node = { op: TOKEN.NOT, operand: node }; }
      return node;
    }
    function parseAtom() {
      var t = peek();
      if (!t) throw new Error('The expression ends early: an operand is missing at the end');
      if (t.type === TOKEN.LPAREN) {
        advance(); var node = parseOr();
        if (!peek() || peek().type !== TOKEN.RPAREN) throw new Error('Missing closing parenthesis for "(" at position ' + t.pos);
        advance();
        while (peek() && peek().type === TOKEN.NOT && peek().postfix) { advance(); node = { op: TOKEN.NOT, operand: node }; }
        return node;
      }
      if (t.type === TOKEN.VAR) { advance(); return { op: TOKEN.VAR, name: t.name }; }
      if (t.type === TOKEN.LITERAL) { advance(); return { op: TOKEN.LITERAL, value: t.value }; }
      throw new Error('Expected a variable, 0, 1 or "(" at position ' + t.pos + ', found "' + t.text + '"');
    }
    var ast = parseOr();
    if (pos < tokens.length) {
      var t = tokens[pos];
      throw new Error(t.type === TOKEN.RPAREN ? 'Unmatched ")" at position ' + t.pos : 'Unexpected "' + t.text + '" at position ' + t.pos);
    }
    return ast;
  }

  function evaluate(ast, env) {
    switch (ast.op) {
      case TOKEN.VAR: return env[ast.name] || 0;
      case TOKEN.LITERAL: return ast.value;
      case TOKEN.NOT: return evaluate(ast.operand, env) ? 0 : 1;
      case TOKEN.AND: return evaluate(ast.left, env) & evaluate(ast.right, env);
      case TOKEN.OR: return evaluate(ast.left, env) | evaluate(ast.right, env);
      case TOKEN.NOR: return (evaluate(ast.left, env) | evaluate(ast.right, env)) ? 0 : 1;
      case TOKEN.NAND: return (evaluate(ast.left, env) & evaluate(ast.right, env)) ? 0 : 1;
      case TOKEN.XOR: return evaluate(ast.left, env) ^ evaluate(ast.right, env);
      case TOKEN.XNOR: return (evaluate(ast.left, env) ^ evaluate(ast.right, env)) ? 0 : 1;
      default: throw new Error('Unknown op: ' + ast.op);
    }
  }

  // Rows MSB-first: row i sets the first variable to the top bit of i
  function computeTruthTable(ast, varNames) {
    var n = varNames.length, rows = 1 << n, table = [];
    for (var i = 0; i < rows; i++) {
      var env = Object.create(null);
      varNames.forEach(function (v, idx) { env[v] = (i >> (n - 1 - idx)) & 1; });
      table.push({ env: env, result: evaluate(ast, env) });
    }
    return table;
  }

  global.BoolExpr = {
    TOKEN: TOKEN, SYMBOLS: SYMBOLS, KEYWORDS: KEYWORDS,
    tokenize: tokenize, parse: parse, evaluate: evaluate,
    computeTruthTable: computeTruthTable, extractVars: extractVars,
  };
})(typeof window !== 'undefined' ? window : globalThis);
