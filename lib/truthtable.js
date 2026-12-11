/* ================================================================
   Truth-table input — /lib/truthtable.js
   Used by /kmap/ and /circuitgen/ (Truth table input mode): what happens to the outputs
   when the variable list changes.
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

  global.TruthTableInput = { memory: memory, forget: forget, resize: resize };
})(typeof window !== 'undefined' ? window : globalThis);
