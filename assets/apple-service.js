/* Shared Apple-minimal service page motion & segmented controls
 * Used by: services/shanghai-airport.html, services/hourly.html, services/citytocity.html
 */
(function () {
  if (window.__appleServiceInit) return;
  window.__appleServiceInit = true;

  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var hasIO = 'IntersectionObserver' in window;

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  function initTabs(seg) {
    var tabs = Array.prototype.slice.call(seg.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;
    function activate(tab, focus) {
      var idx = tabs.indexOf(tab);
      seg.setAttribute('data-active-index', String(idx));
      seg.setAttribute('data-active', tab.getAttribute('data-tab') || String(idx));
      tabs.forEach(function (t) {
        var active = t === tab;
        t.setAttribute('aria-selected', active ? 'true' : 'false');
        t.setAttribute('tabindex', active ? '0' : '-1');
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !active;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, idx) {
      tab.addEventListener('click', function () { activate(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next >= 0) {
          e.preventDefault();
          activate(tabs[next], true);
        }
      });
    });
    var initial = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0];
    activate(initial, false);
  }

  function initReveal() {
    var reveals = Array.prototype.slice.call(document.querySelectorAll('.sh-reveal'));
    if (!reveals.length) return;

    function revealAll() {
      reveals.forEach(function (el) { el.classList.add('is-in'); });
      if (observer) observer.disconnect();
    }

    var observer = null;
    if (!hasIO || (motionQuery && motionQuery.matches)) {
      revealAll();
      return;
    }

    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -16px 0px', threshold: 0 });

    var viewport = window.innerHeight || document.documentElement.clientHeight;
    reveals.forEach(function (el) {
      if (el.getBoundingClientRect().top < viewport) el.classList.add('is-in');
      else observer.observe(el);
    });

    // Keyboard focus should never land inside an element that is still hidden.
    document.addEventListener('focusin', function (e) {
      var el = e.target.closest && e.target.closest('.sh-reveal');
      if (el && !el.classList.contains('is-in')) {
        el.classList.add('is-in');
        observer.unobserve(el);
      }
    });

    if (motionQuery) {
      var onChange = function (e) { if (e.matches) revealAll(); };
      if (motionQuery.addEventListener) motionQuery.addEventListener('change', onChange);
      else if (motionQuery.addListener) motionQuery.addListener(onChange);
    }
  }

  ready(function () {
    Array.prototype.forEach.call(document.querySelectorAll('.sh-seg'), initTabs);
    // Reveal in-viewport items in the same task that enables the hidden state.
    document.documentElement.classList.add('sh-js');
    try {
      initReveal();
    } catch (err) {
      Array.prototype.forEach.call(document.querySelectorAll('.sh-reveal'), function (el) {
        el.classList.add('is-in');
      });
    }
  });
})();
