/* ================================================================
   Truth-table input — /lib/truthtable.js
   Used by /kmap/ and /circuitgen/ (Truth table input mode): reading the variable list, the
   editable table (click an output to cycle 0, 1, X; keys 0, 1 and X set it), and what
   happens to the outputs when the variable list changes.
   - Same number of variables (a rename): outputs stay row for row; only headings change.
   - A different number: a fresh all-0 table, but the table being left is remembered by its
     size, so getting back to that size brings it back (backspacing a name to retype it).
   - Erasing every name, Reset, or loading a table from elsewhere forgets what was kept.
   ================================================================ */
(function (global) {
  'use strict';

  function memory() { return { saved: Object.create(null) }; }
  function forget(mem) { if (mem) mem.saved = Object.create(null); }

  function resize(oldVars, oldVals, newVars, mem) {
    var n = newVars.length, rows = 1 << n;
    var oldOk = oldVars && oldVars.length && oldVals && oldVals.length === 1 << oldVars.length;
    if (oldOk && oldVars.length === n) return oldVals.slice();
    if (mem) {
      if (oldOk) mem.saved[oldVars.length] = oldVals.slice();
      var back = mem.saved[n];
      if (back && back.length === rows) return back.slice();
    }
    return new Array(rows).fill(0);
  }

  var KEYWORDS = { not: 1, and: 1, or: 1, nand: 1, nor: 1, xor: 1, xnor: 1 };

  // "A, B, C" or "A B C" → ['A', 'B', 'C']. min and max are the tool's limits (the K-map needs 2).
  function parseVars(raw, min, max) {
    min = min || 1; max = max || 6;
    var parts = String(raw || '').split(/[,\s]+/).filter(Boolean);
    if (parts.length < min) throw new Error('Enter ' + min + ' to ' + max + ' variable names, for example A, B, C.');
    if (parts.length > max) throw new Error('Up to ' + max + ' variables are supported.');
    var seen = Object.create(null);
    parts.forEach(function (v) {
      if (/^[0-9]/.test(v)) throw new Error('Variable "' + v + '" can\'t start with a number.');
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(v)) throw new Error('"' + v + '" is not a valid variable name.');
      var low = v.toLowerCase();
      if (KEYWORDS[low]) throw new Error('"' + v + '" is a gate keyword and can\'t be a variable name.');
      if (seen[low]) throw new Error('Duplicate variable "' + v + '". Names ignore case, so a and A are the same variable.');
      seen[low] = true;
    });
    return parts;
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function valClass(val) { return 'tt-val ' + (val === 1 ? 'v1' : val === 'X' ? 'vx' : 'v0'); }
  function valLabel(idx, val) { return 'Row ' + idx + ' output ' + val + ', click to toggle'; }

  // Draw the table into wrap: input columns, then the output column headed outLabel
  function render(wrap, vars, vals, outLabel) {
    var n = vars.length, rows = 1 << n;
    var html = '<table class="tt-edit"><thead><tr>';
    vars.forEach(function (v) { html += '<th>' + esc(v) + '</th>'; });
    html += '<th class="tt-out">' + esc(outLabel || 'Out') + '</th></tr></thead><tbody>';
    for (var i = 0; i < rows; i++) {
      html += '<tr data-row="' + i + '">';
      for (var j = 0; j < n; j++) {
        var bit = (i >> (n - 1 - j)) & 1;
        html += '<td class="' + (bit ? 'tt-one' : '') + '">' + bit + '</td>';
      }
      html += '<td class="tt-out"><button type="button" class="' + valClass(vals[i]) + '" data-row="' + i + '" aria-label="' + valLabel(i, vals[i]) + '">' + vals[i] + '</button></td></tr>';
    }
    wrap.innerHTML = html + '</tbody></table>';
  }

  // Update one output cell in place (keeps keyboard focus on it)
  function syncRow(wrap, idx, val) {
    var btn = wrap.querySelector('.tt-val[data-row="' + idx + '"]');
    if (!btn) return;
    btn.textContent = String(val);
    btn.className = valClass(val);
    btn.setAttribute('aria-label', valLabel(idx, val));
  }

  function next(val) { return val === 0 ? 1 : val === 1 ? 'X' : 0; }

  // on.cycle(idx): an output was clicked; on.set(idx, val): 0, 1 or X typed on an output;
  // on.row(idx), optional: the rest of a row was clicked (defaults to cycle)
  function bind(wrap, on) {
    wrap.addEventListener('click', function (e) {
      var btn = e.target.closest('.tt-val');
      if (btn) { on.cycle(+btn.dataset.row); return; }
      var row = e.target.closest('tbody tr');
      if (row) (on.row || on.cycle)(+row.dataset.row);
    });
    wrap.addEventListener('keydown', function (e) {
      var btn = e.target.closest('.tt-val');
      if (!btn) return;
      var idx = +btn.dataset.row, k = e.key;
      var val = k === '0' ? 0 : k === '1' ? 1 : (k === 'x' || k === 'X') ? 'X' : null;
      if (val === null) return;
      e.preventDefault();
      on.set(idx, val);
    });
  }

  global.TruthTableInput = {
    memory: memory, forget: forget, resize: resize,
    parseVars: parseVars, render: render, syncRow: syncRow, bind: bind, next: next,
  };
})(typeof window !== 'undefined' ? window : globalThis);
