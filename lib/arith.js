/* Shared arithmetic utilities and opt-in Call-the-race controller for /adders/ and /multipliers/. */
(function () {
  'use strict';

  function mask(n) {
    if (n >= 32) return 0xFFFFFFFF;
    return (1 << n) - 1;
  }

  function clamp(val, n) {
    return (val & mask(n)) >>> 0;
  }

  function bitAt(val, i) {
    return (val >>> i) & 1;
  }

  function toBin(val, n) {
    var s = '';
    for (var i = n - 1; i >= 0; i--) s += bitAt(val, i);
    return s;
  }

  function toHex(val, n) {
    var digits = Math.ceil(n / 4);
    return '0x' + (val >>> 0).toString(16).toUpperCase().padStart(digits, '0');
  }

  function toSigned(val, n) {
    if (n >= 32) return val | 0;
    var msb = 1 << (n - 1);
    if (val & msb) return val - (1 << n);
    return val;
  }

  function fromSigned(val, n) {
    return clamp(val, n);
  }

  function parseValue(str, n, signed, label) {
    str = String(str == null ? '' : str).trim().replace(/_/g, '');
    if (str === '') return 0;
    var m = /^(-?)(?:0x([0-9a-f]+)|0b([01]+)|0o([0-7]+)|(\d+))$/i.exec(str);
    if (!m) throw new Error('Operand ' + label + ' ("' + str + '") is not a valid decimal, 0x hex, 0b binary or 0o octal number.');
    var neg = m[1] === '-';
    var mag = m[2] ? parseInt(m[2], 16) : m[3] ? parseInt(m[3], 2) : m[4] ? parseInt(m[4], 8) : parseInt(m[5], 10);
    var val = neg ? -mag : mag;
    var max = Math.pow(2, n);
    if (m[5] !== undefined && signed) {
      if (val < -max / 2 || val > max / 2 - 1) {
        throw new Error('Operand ' + label + ' (' + val + ') is out of ' + n + '-bit signed range [' + (-max / 2) + ', ' + (max / 2 - 1) + '].');
      }
    } else if (neg && !signed) {
      throw new Error('Operand ' + label + ' is negative. Turn on Signed to enter negative values.');
    } else if (mag > max - 1 || (neg && mag > max / 2)) {
      throw new Error('Operand ' + label + ' (' + str + ') does not fit in ' + n + ' bits.');
    }
    return fromSigned(val, n);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var toastTimers = Object.create(null);
  function showToast(msg, elId, ms) {
    var text = msg == null ? '' : String(msg).trim();
    if (!text) return;
    var id = elId || 'toast';
    var t = document.getElementById(id);
    if (!t) return;
    t.textContent = text;
    t.hidden = false;
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toastTimers[id]);
    toastTimers[id] = setTimeout(function () {
      t.classList.remove('show');
      t.hidden = true;
      t.textContent = '';
    }, ms || 2200);
  }

  function copyLearnPrompt(text, label, toastElId) {
    if (typeof window.p14mCopy !== 'function') return;
    window.p14mCopy(text).then(function (ok) {
      if (!(ok && window.p14mCopy.shown)) {
        showToast(ok ? ('Copied ' + (label || 'prompt')) : 'Could not copy. Select it and copy by hand.', toastElId);
      }
    });
  }

  /* Shared opt-in "Call the race" quiz controller for Adders and Multipliers.
     Starts OFF by default so normal compute flows straight into the visualization. */
  function createCallTheRace(cfg) {
    var game = { on: false, pending: false, locked: false, scored: false, pick: null, guess: null, lastSig: '' };

    function loadScore() {
      try { return Object.assign({ score: 0, streak: 0, best: 0 }, JSON.parse(localStorage.getItem(cfg.scoreKey)) || {}); }
      catch (e) { return { score: 0, streak: 0, best: 0 }; }
    }
    function saveScore(sc) {
      try { localStorage.setItem(cfg.scoreKey, JSON.stringify(sc)); } catch (e) {}
    }
    function scoreLine(sc) {
      return '<p class="call-score"><span>Score <b>' + sc.score + '</b></span><span>Streak <b>' + sc.streak + '</b></span><span>Best streak <b>' + sc.best + '</b></span></p>';
    }
    function winners() {
      var keys = cfg.getKeys();
      var best = Math.min.apply(Math, keys.map(cfg.laneDelay));
      return { keys: keys.filter(function (k) { return cfg.laneDelay(k) === best; }), delay: best };
    }
    function currentSig() {
      return cfg.getBitWidth() + ':' + cfg.getKeys().join(',');
    }

    function render() {
      var panel = document.getElementById(cfg.panelId || 'callPanel');
      if (!panel) return;
      var keys = cfg.getKeys();
      var multi = keys.length > 1;
      var sc = loadScore();
      if (game.pending) {
        var picks = multi ? '<p class="lbl call-q" id="callQ">' + escapeHtml(cfg.question) + '</p>' +
          '<div class="call-picks" role="group" aria-labelledby="callQ">' + keys.map(function (k) {
            return '<button class="btn-t" type="button" data-pick="' + k + '" aria-pressed="' + (game.pick === k) + '">' + escapeHtml(cfg.laneName(k)) + '</button>';
          }).join('') + '</div>' : '';
        var who = multi ? 'Its delay' : cfg.laneName(keys[0]) + ' delay';
        panel.innerHTML = '<div class="result-label">Call the race</div>' + picks +
          '<div class="call-guess"><label class="lbl" for="callGuess" style="margin:0">' + escapeHtml(who) + ', in gate delays' + (multi ? ' (optional)' : '') + '</label>' +
          '<input class="inp" id="callGuess" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="e.g. 16"></div>' +
          '<div class="btn-row"><button class="btn-go" type="button" id="callGo"' + (multi && !game.pick ? ' disabled' : '') + '>Start the race</button>' +
          '<button class="btn-t" type="button" id="callSkip">Skip and show</button></div>' +
          (sc.score || sc.best ? scoreLine(sc) : '');
        panel.querySelectorAll('[data-pick]').forEach(function (b) {
          b.addEventListener('click', function () {
            game.pick = b.dataset.pick;
            panel.querySelectorAll('[data-pick]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            document.getElementById('callGo').disabled = false;
          });
        });
        var g = document.getElementById('callGuess');
        g.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !document.getElementById('callGo').disabled) lock(); });
        document.getElementById('callGo').addEventListener('click', lock);
        document.getElementById('callSkip').addEventListener('click', function () {
          game.pending = false;
          game.lastSig = currentSig();
          cfg.onReveal(true);
          panel.hidden = true;
        });
        panel.hidden = false;
      } else if (game.locked && !game.scored) {
        var gs = game.guess != null ? ', ' + game.guess + ' gate delays' : '';
        panel.innerHTML = '<div class="result-label">Call the race</div><p class="call-verdict">Your call: ' +
          escapeHtml(multi ? cfg.laneName(game.pick) : cfg.laneName(keys[0])) + gs + '. Run the race to the end to score it.</p>';
        panel.hidden = false;
      } else {
        panel.hidden = true;
      }
    }

    function lock() {
      var keys = cfg.getKeys();
      if (keys.length === 1) game.pick = keys[0];
      var gEl = document.getElementById('callGuess');
      var raw = (gEl ? gEl.value : '').trim();
      if (raw !== '' && !/^\d{1,4}$/.test(raw)) {
        showToast('Enter the delay as a whole number of gate delays, like 12, or leave it empty.');
        return;
      }
      if (keys.length === 1 && raw === '') {
        showToast('Enter a delay in gate delays to call it, or skip.');
        return;
      }
      game.guess = raw === '' ? null : parseInt(raw, 10);
      game.pending = false;
      game.locked = true;
      game.lastSig = currentSig();
      render();
      cfg.onStartAfterCall();
    }

    function score() {
      if (!game.locked || game.scored) return;
      game.scored = true;
      var keys = cfg.getKeys();
      var w = winners();
      var sc = loadScore();
      var pts = 0, parts = [], right = true;
      if (keys.length > 1) {
        var names = w.keys.map(cfg.laneName);
        var tie = w.keys.length > 1
          ? 'Tie: ' + names.join(' and ') + ' at ' + w.delay + ' gate delays.'
          : names[0] + ' finishes first at ' + w.delay + ' gate delays.';
        if (w.keys.indexOf(game.pick) >= 0) { pts += 1; parts.push('Right. ' + tie); }
        else { right = false; parts.push('Not this time. ' + tie); }
      }
      if (game.guess != null) {
        var truth = cfg.laneDelay(game.pick);
        if (game.guess === truth) { pts += 2; parts.push('Exact delay: ' + truth + '.'); }
        else {
          if (keys.length === 1) right = false;
          parts.push(cfg.laneName(game.pick) + ' takes ' + truth + ' gate delays; you said ' + game.guess + '.');
        }
      }
      sc.score += pts;
      sc.streak = right ? sc.streak + 1 : 0;
      sc.best = Math.max(sc.best, sc.streak);
      saveScore(sc);
      if (window.P14M && window.P14M.track) {
        window.P14M.track('practice_answer', { tool: cfg.tool, quiz: 'race', result: right ? 'correct' : 'wrong', size: cfg.getBitWidth(), streak: sc.streak });
      }
      cfg.onReveal(false);
      var panel = document.getElementById(cfg.panelId || 'callPanel');
      if (panel) {
        panel.innerHTML = '<div class="result-label">Call the race</div>' +
          '<p class="call-verdict ' + (right ? 'right' : 'wrong') + '">' + escapeHtml(parts.join(' ')) + (pts ? ' +' + pts : '') + '</p>' + scoreLine(sc);
        panel.hidden = false;
      }
    }

    // Prepare for a new compute. Returns true if the race should pause for a call.
    function prepare(fromUser) {
      var sig = currentSig();
      var shouldAsk = !!(fromUser && game.on && cfg.getKeys().length >= 1 && sig !== game.lastSig);
      game.pending = shouldAsk;
      game.locked = false;
      game.scored = false;
      game.pick = null;
      game.guess = null;
      return shouldAsk;
    }

    function resetState() {
      game.pending = false;
      game.locked = false;
      game.scored = false;
      game.pick = null;
      game.guess = null;
      game.lastSig = '';
      var panel = document.getElementById(cfg.panelId || 'callPanel');
      if (panel) panel.hidden = true;
    }

    return {
      state: game,
      render: render,
      score: score,
      prepare: prepare,
      reset: resetState,
      isHidingDelays: function () { return game.pending || (game.locked && !game.scored); },
    };
  }

  window.P14MArith = {
    mask: mask,
    clamp: clamp,
    bitAt: bitAt,
    toBin: toBin,
    toHex: toHex,
    toSigned: toSigned,
    fromSigned: fromSigned,
    parseValue: parseValue,
    escapeHtml: escapeHtml,
    showToast: showToast,
    copyLearnPrompt: copyLearnPrompt,
    createCallTheRace: createCallTheRace,
  };
})();
