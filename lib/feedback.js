/* ─────────────────────────────────────────────────────────────
   p14m feedback widget: "Useful?" with thumbs up and down.
   Drop-in: <div class="feedback-box" data-topic="tool-<name>"
                 data-label="Was this tool useful?"></div>
   and include this script (defer) anywhere on the page.

   Cost model: no Firestore reads. Pages only *write* on click:
   one vote per browser (remembered in localStorage), which can be
   switched to the other thumb but not taken back. firestore.rules
   only accepts a +1, or a +1/-1 switch, so counts can't be forged
   to arbitrary numbers. Counts are kept
   in Firestore for the admin (viewable in the Firebase console)
   and are not shown to visitors.

   Firebase SDK is lazy-loaded on first click so pages stay fast
   and users who never vote pay zero bandwidth beyond this file.
   ───────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDjXO28mfjl3L85F91DhWuaYNMIvYcDdPM',
    authDomain: 'p14m-helpful-counter.firebaseapp.com',
    projectId: 'p14m-helpful-counter',
    storageBucket: 'p14m-helpful-counter.firebasestorage.app',
    messagingSenderId: '109214087494',
    appId: '1:109214087494:web:6affe1ce6be75c1d298d47'
  };

  var _ready = null;

  function loadFirebase() {
    if (_ready) return _ready;
    _ready = new Promise(function (resolve) {
      var s1 = document.createElement('script');
      s1.src = 'https://www.gstatic.com/firebasejs/12.10.0/firebase-app-compat.js';
      s1.onload = function () {
        var s2 = document.createElement('script');
        s2.src = 'https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore-compat.js';
        s2.onload = function () {
          try {
            if (!window.firebase.apps || !window.firebase.apps.length) {
              firebase.initializeApp(FIREBASE_CONFIG);
            }
            resolve(firebase.firestore());
          } catch (_) { resolve(null); }
        };
        s2.onerror = function () { resolve(null); };
        document.head.appendChild(s2);
      };
      s1.onerror = function () { resolve(null); };
      document.head.appendChild(s1);
    });
    return _ready;
  }

  // Phosphor thumbs: outline at rest, the whole silhouette solid once picked
  var ICON = {
    up: {
      line: 'M234,80.12A24,24,0,0,0,216,72H160V56a40,40,0,0,0-40-40,8,8,0,0,0-7.16,4.42L75.06,96H32a16,16,0,0,0-16,16v88a16,16,0,0,0,16,16H204a24,24,0,0,0,23.82-21l12-96A24,24,0,0,0,234,80.12ZM32,112H72v88H32ZM223.94,97l-12,96a8,8,0,0,1-7.94,7H88V105.89l36.71-73.43A24,24,0,0,1,144,56V80a8,8,0,0,0,8,8h64a8,8,0,0,1,7.94,9Z',
      solid: 'M234,80.12A24,24,0,0,0,216,72H160V56a40,40,0,0,0-40-40,8,8,0,0,0-7.16,4.42L75.06,96H32a16,16,0,0,0-16,16v88a16,16,0,0,0,16,16H204a24,24,0,0,0,23.82-21l12-96A24,24,0,0,0,234,80.12ZM32,112H72v88H32Z'
    },
    down: {
      line: 'M239.82,157l-12-96A24,24,0,0,0,204,40H32A16,16,0,0,0,16,56v88a16,16,0,0,0,16,16H75.06l37.78,75.58A8,8,0,0,0,120,240a40,40,0,0,0,40-40V184h56a24,24,0,0,0,23.82-27ZM72,144H32V56H72Zm150,21.29a7.88,7.88,0,0,1-6,2.71H152a8,8,0,0,0-8,8v24a24,24,0,0,1-19.29,23.54L88,150.11V56H204a8,8,0,0,1,7.94,7l12,96A7.87,7.87,0,0,1,222,165.29Z',
      solid: 'M239.82,157l-12-96A24,24,0,0,0,204,40H32A16,16,0,0,0,16,56v88a16,16,0,0,0,16,16H75.06l37.78,75.58A8,8,0,0,0,120,240a40,40,0,0,0,40-40V184h56a24,24,0,0,0,23.82-27ZM72,144H32V56H72Z'
    }
  };
  var FORM = 'https://forms.gle/o4SRUF6Td7EcbGat5';

  function svg(kind, picked) {
    return '<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="' + ICON[kind][picked ? 'solid' : 'line'] + '"/></svg>';
  }

  // 'up' or 'down'; votes from the old one-button widget were stored as 'yes'
  function getVote(topicId) {
    var v = null;
    try { v = localStorage.getItem('feedback_' + topicId); } catch (_) {}
    return v === 'yes' ? 'up' : v;
  }
  function setVote(topicId, v) { try { localStorage.setItem('feedback_' + topicId, v); } catch (_) {} }

  var FIELD = { up: 'helpful', down: 'notHelpful' };
  // A first vote adds 1 to its counter; a switch moves 1 from the old counter to the new one in one write
  function writeVote(topicId, v, prev) {
    if (window.P14M && P14M.track) P14M.track('feedback_vote', { topic: topicId, vote: v });
    loadFirebase().then(function (db) {
      if (!db) return;
      try {
        var inc = {};
        inc[FIELD[v]] = firebase.firestore.FieldValue.increment(1);
        if (prev && FIELD[prev]) inc[FIELD[prev]] = firebase.firestore.FieldValue.increment(-1);
        db.collection('feedback').doc(topicId).set(inc, { merge: true }).catch(function () {});
      } catch (_) { /* ignore */ }
    });
  }

  function mount(el) {
    var topicId = el.dataset.topic;
    if (!topicId) return;

    function render(vote, justNow) {
      var btn = function (kind, label) {
        var on = vote === kind;
        return '<button class="feedback-btn" type="button" data-vote="' + kind + '" aria-label="' + label + '"' +
          (vote ? ' aria-pressed="' + on + '"' : '') + (on ? ' data-picked aria-disabled="true"' : '') + '>' + svg(kind, on) + '</button>';
      };
      var note = '';
      if (vote === 'up') note = 'Thanks.';
      if (vote === 'down') note = 'Thanks. What was missing? <a href="' + FORM + '" target="_blank" rel="noopener">Tell me</a>';
      el.innerHTML =
        '<span class="feedback-q" id="fq-' + topicId + '">Useful?</span>' +
        '<div class="feedback-btns" role="group" aria-labelledby="fq-' + topicId + '">' + btn('up', 'Yes, useful') + btn('down', 'Not useful') + '</div>' +
        '<span class="feedback-thanks" role="status">' + (justNow || vote ? note : '') + '</span>';
    }

    render(getVote(topicId));
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-vote]');
      if (!b) return;
      var v = b.getAttribute('data-vote'), prev = getVote(topicId);
      if (v === prev) return;   // already counted; a vote can be switched, not cast twice
      setVote(topicId, v);
      writeVote(topicId, v, prev);    // lazy-loads Firebase only here
      render(v, true);
      var picked = el.querySelector('[data-picked]');
      if (picked) { picked.classList.add('just-picked'); picked.focus({ preventScroll: true }); }
    });
  }

  function init() {
    document.querySelectorAll('.feedback-box[data-topic]').forEach(mount);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
