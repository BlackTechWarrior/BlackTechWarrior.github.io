/* p14m step player: one set of controls for everything on the site that steps
   (adder and multiplier races, cache access sequences, order matching).

   var player = p14mPlayer({
     mount:  element the player is drawn into (its contents are replaced),
     name:   what is being played, for the group label ("Race"),
     count:  number of positions, 0 .. count - 1,
     index:  starting position (default 0),
     render: function (i) { ... } shows position i; called on every move,
     label:  function (i) -> string describing position i (shown under the bar),
     counter: optional function (i) -> the count shown before the label
             (default "i + 1 of count"),
     wait:   optional function (i) -> how long to hold position i while playing,
             in units of the base interval (default 1),
     baseMs: base interval at normal speed (default 600),
     onState: optional function (playing) called when play starts or stops
   }) -> { set(i), step(d), play(), pause(), toggle(), reset(count, index),
           refresh(), index, count, playing, el }

   Keyboard, while focus is inside the player: space plays or pauses, the left
   and right arrows step, Home and End jump to the ends. With
   prefers-reduced-motion the player never starts on its own: p14mPlayer.reducedMotion
   tells a page not to call play() after a compute, so the reader steps instead. */
(function () {
  'use strict';

  var SPEEDS = [
    { key: 'slow', label: 'Slow', factor: 0.5 },
    { key: 'normal', label: 'Normal', factor: 1 },
    { key: 'fast', label: 'Fast', factor: 2.5 }
  ];
  var ICON = {
    back: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M5 4h2v12H5zM16 4v12L8 10z" fill="currentColor"/></svg>',
    fwd: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M13 4h2v12h-2zM4 4v12l8-6z" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M6 3.5v13L16.5 10z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" fill="currentColor"/></svg>'
  };

  var reduced = false;
  try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function savedSpeed() {
    try {
      var k = localStorage.getItem('playerSpeed');
      for (var i = 0; i < SPEEDS.length; i++) if (SPEEDS[i].key === k) return i;
    } catch (e) {}
    return 1;
  }

  var uid = 0;

  window.p14mPlayer = function (opts) {
    var mount = opts.mount;
    var count = Math.max(1, opts.count | 0);
    var index = Math.min(Math.max(0, opts.index | 0), count - 1);
    var speed = savedSpeed();
    var playing = false;
    var timer = null;
    var id = 'player-' + (++uid);

    var el = document.createElement('div');
    el.className = 'player';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', (opts.name || 'Steps') + ' player');
    var speedHtml = '';
    for (var s = 0; s < SPEEDS.length; s++) {
      speedHtml += '<button class="mode-btn" type="button" data-speed="' + s + '" aria-pressed="false">' + SPEEDS[s].label + '</button>';
    }
    el.innerHTML =
      '<div class="player-bar">' +
        '<div class="player-btns">' +
          '<button class="player-btn" type="button" data-act="back" aria-label="Step back" title="Step back">' + ICON.back + '</button>' +
          '<button class="player-btn player-play" type="button" data-act="play" aria-label="Play" title="Play (space)">' + ICON.play + '</button>' +
          '<button class="player-btn" type="button" data-act="fwd" aria-label="Step forward" title="Step forward">' + ICON.fwd + '</button>' +
        '</div>' +
        '<input class="player-scrub" type="range" min="0" step="1" aria-label="Timeline" id="' + id + '-scrub">' +
        '<div class="mode-selector player-speed" role="group" aria-label="Speed">' + speedHtml + '</div>' +
      '</div>' +
      '<p class="player-label" aria-live="polite"><span class="player-count"></span><span class="player-text"></span></p>';
    mount.innerHTML = '';
    mount.appendChild(el);

    var btnBack = el.querySelector('[data-act="back"]');
    var btnPlay = el.querySelector('[data-act="play"]');
    var btnFwd = el.querySelector('[data-act="fwd"]');
    var scrub = el.querySelector('.player-scrub');
    var countEl = el.querySelector('.player-count');
    var textEl = el.querySelector('.player-text');
    var speedBtns = el.querySelectorAll('[data-speed]');

    function paintSpeed() {
      for (var i = 0; i < speedBtns.length; i++) {
        var on = i === speed;
        speedBtns[i].classList.toggle('on', on);
        speedBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }

    function paint() {
      scrub.max = String(count - 1);
      scrub.value = String(index);
      scrub.style.setProperty('--fill', (count > 1 ? index / (count - 1) * 100 : 0) + '%');
      scrub.setAttribute('aria-valuetext', 'Step ' + (index + 1) + ' of ' + count);
      scrub.disabled = count < 2;
      btnBack.disabled = index <= 0;
      btnFwd.disabled = index >= count - 1;
      btnPlay.innerHTML = playing ? ICON.pause : ICON.play;
      btnPlay.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      btnPlay.title = playing ? 'Pause (space)' : 'Play (space)';
      btnPlay.classList.toggle('on', playing);
      btnPlay.disabled = count < 2;
      countEl.textContent = opts.counter ? opts.counter(index) : (index + 1) + ' of ' + count;
      textEl.textContent = opts.label ? opts.label(index) : '';
    }

    function go(i) {
      i = Math.min(Math.max(0, i), count - 1);
      index = i;
      if (opts.render) opts.render(i);
      paint();
    }

    function schedule() {
      clearTimeout(timer);
      if (!playing) return;
      var units = opts.wait ? opts.wait(index) : 1;
      if (!(units > 0)) units = 1;
      timer = setTimeout(function () {
        if (!playing) return;
        if (index >= count - 1) { pause(); return; }
        go(index + 1);
        if (index >= count - 1) pause();
        else schedule();
      }, (opts.baseMs || 600) * units / SPEEDS[speed].factor);
    }

    function play() {
      if (count < 2) return;
      if (index >= count - 1) go(0);
      playing = true;
      paint();
      if (opts.onState) opts.onState(true);
      schedule();
    }
    function pause() {
      var was = playing;
      playing = false;
      clearTimeout(timer);
      paint();
      if (was && opts.onState) opts.onState(false);
    }
    function toggle() { if (playing) pause(); else play(); }
    function step(d) { pause(); go(index + d); }

    btnBack.addEventListener('click', function () { step(-1); });
    btnFwd.addEventListener('click', function () { step(1); });
    btnPlay.addEventListener('click', toggle);
    scrub.addEventListener('input', function () { var v = parseInt(scrub.value, 10) || 0; pause(); go(v); });
    for (var b = 0; b < speedBtns.length; b++) {
      speedBtns[b].addEventListener('click', function (e) {
        speed = parseInt(e.currentTarget.getAttribute('data-speed'), 10);
        try { localStorage.setItem('playerSpeed', SPEEDS[speed].key); } catch (err) {}
        paintSpeed();
        if (playing) schedule();
      });
    }

    // Space would also click the focused button on keyup; swallow it so one press is one toggle
    var swallowSpace = false;
    el.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key;
      if (k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) toggle();
        swallowSpace = true;
      } else if (k === 'ArrowLeft' || k === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation(); step(-1);
      } else if (k === 'ArrowRight' || k === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation(); step(1);
      } else if (k === 'Home') {
        e.preventDefault(); e.stopPropagation(); pause(); go(0);
      } else if (k === 'End') {
        e.preventDefault(); e.stopPropagation(); pause(); go(count - 1);
      }
    });
    el.addEventListener('keyup', function (e) {
      if ((e.key === ' ' || e.key === 'Spacebar') && swallowSpace) {
        e.preventDefault();
        swallowSpace = false;
      }
    });

    paintSpeed();
    go(index);

    var api = {
      el: el,
      set: function (i) { go(i); },
      step: step,
      play: play,
      pause: pause,
      toggle: toggle,
      reset: function (n, i) {
        // Stop without painting: the old position may not exist in the new timeline
        var was = playing;
        playing = false;
        clearTimeout(timer);
        count = Math.max(1, n | 0);
        go(i == null ? 0 : i);
        if (was && opts.onState) opts.onState(false);
      },
      refresh: function () { go(index); }
    };
    Object.defineProperty(api, 'index', { get: function () { return index; } });
    Object.defineProperty(api, 'count', { get: function () { return count; } });
    Object.defineProperty(api, 'playing', { get: function () { return playing; } });
    return api;
  };
  window.p14mPlayer.reducedMotion = reduced;
})();

/* p14m run bar: while a run is on screen, the setup card folds into one line so the
   output gets the page's width. The line says what is running, keeps the fields people
   change between runs (operands) editable, and has the run button and Edit setup.

   var run = p14mRunBar({
     layout:  the .tool-layout element,
     summary: function () -> text describing the current setup ("8-bit unsigned: ..."),
     fields:  function () -> [{ label, source }] inputs mirrored in the bar (source is the real input),
     go:      { label: 'Compute sum', run: function () {...} }  runs with the mirrored values
   }) -> { enter(), exit(focus), active }

   enter() folds the setup; exit() opens it again (and focuses its first control when
   asked). A page calls enter() after a run the reader started and exit() when an error
   needs the setup card, or on Reset. */
(function () {
  'use strict';
  window.p14mRunBar = function (opts) {
    var layout = opts.layout;
    var controls = layout.querySelector('.tool-controls');
    var bar = document.createElement('div');
    bar.className = 'section run-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Current run');
    layout.insertBefore(bar, layout.firstChild);
    var active = false;
    var mirrors = [];

    function run() {
      mirrors.forEach(function (m) { m.source.value = m.input.value; });
      opts.go.run();
    }

    function build() {
      bar.innerHTML = '';
      var sum = document.createElement('p');
      sum.className = 'run-sum';
      sum.textContent = opts.summary();
      bar.appendChild(sum);
      var row = document.createElement('div');
      row.className = 'run-row';
      mirrors = (opts.fields ? opts.fields() : []).map(function (f, i) {
        var wrap = document.createElement('div');
        wrap.className = 'run-field';
        var id = 'run-f-' + i;
        var lab = document.createElement('label');
        lab.className = 'lbl';
        lab.htmlFor = id;
        lab.textContent = f.label;
        var inp = document.createElement('input');
        inp.className = 'inp';
        inp.id = id;
        inp.value = f.source.value;
        inp.spellcheck = false;
        inp.autocomplete = 'off';
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
        wrap.appendChild(lab);
        wrap.appendChild(inp);
        row.appendChild(wrap);
        return { input: inp, source: f.source };
      });
      var go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn-go';
      go.textContent = opts.go.label;
      go.addEventListener('click', run);
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn-t';
      edit.textContent = 'Edit setup';
      edit.addEventListener('click', function () { api.exit(true); });
      var btns = document.createElement('div');
      btns.className = 'run-btns';
      btns.appendChild(go);
      btns.appendChild(edit);
      row.appendChild(btns);
      bar.appendChild(row);
    }

    var api = {
      enter: function () {
        var had = document.activeElement && bar.contains(document.activeElement) ? document.activeElement.id : null;
        build();
        active = true;
        layout.classList.add('is-running');
        if (had && document.getElementById(had)) document.getElementById(had).focus();
      },
      exit: function (focus) {
        if (!active) return;
        mirrors.forEach(function (m) { m.source.value = m.input.value; });
        active = false;
        layout.classList.remove('is-running');
        if (focus && controls) {
          var first = controls.querySelector('button, input, select');
          if (first) first.focus({ preventScroll: true });
          controls.scrollIntoView({ block: 'nearest' });
        }
      }
    };
    Object.defineProperty(api, 'active', { get: function () { return active; } });
    return api;
  };
})();
