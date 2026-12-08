/* p14m docked view: keeps a small live copy of a tool's output in view while
   the reader scrolls through the part of the page that explains it.

   p14mDock({
     source:  element whose leaving the viewport is the trigger (the K-map grid),
     within:  element that must be on screen for the dock to show (the Steps panel),
     label:   short name shown in the dock head ("K-map"),
     render:  function (body) { ... } fills the dock body; called on show and on refresh()
   }) -> { refresh(), hide(), destroy() }

   The dock appears only while `source` is out of view AND `within` is in view,
   so it never covers the thing it copies. One dock per page. Close hides it
   until the reader scrolls `source` back into view. No motion on load; it fades
   in on scroll (instant under prefers-reduced-motion). */
(function () {
  'use strict';
  var active = null;

  window.p14mDock = function (opts) {
    if (active) active.destroy();
    if (!('IntersectionObserver' in window) || !opts.source || !opts.within) {
      return { refresh: function () {}, hide: function () {}, destroy: function () {} };
    }
    var el = document.createElement('aside');
    el.className = 'dock';
    el.setAttribute('aria-label', (opts.label || 'Output') + ', docked copy');
    el.hidden = true;
    el.innerHTML = '<div class="dock-head"><span class="dock-title"></span>' +
      '<button class="dock-close" type="button" aria-label="Hide docked view">Hide</button></div>' +
      '<div class="dock-body"></div>';
    el.querySelector('.dock-title').textContent = opts.label || 'Output';
    var body = el.querySelector('.dock-body');
    document.body.appendChild(el);

    var srcOut = false, withinIn = false, dismissed = false, shown = false;
    function update() {
      var want = srcOut && withinIn && !dismissed;
      if (want === shown) return;
      shown = want;
      if (want) { body.innerHTML = ''; opts.render(body); el.hidden = false; }
      else el.hidden = true;
    }
    var io1 = new IntersectionObserver(function (es) {
      srcOut = !es[es.length - 1].isIntersecting;
      if (!srcOut) dismissed = false;
      update();
    });
    var io2 = new IntersectionObserver(function (es) {
      withinIn = es[es.length - 1].isIntersecting;
      update();
    });
    io1.observe(opts.source);
    io2.observe(opts.within);
    el.querySelector('.dock-close').addEventListener('click', function () { dismissed = true; update(); });

    active = {
      refresh: function () { if (shown) { body.innerHTML = ''; opts.render(body); } },
      hide: function () { dismissed = true; update(); },
      destroy: function () { io1.disconnect(); io2.disconnect(); el.remove(); active = null; }
    };
    return active;
  };
})();
