/* ==========================================================================
   Lyctrides · 2026 Unified Navigation Behavior (assets/brand-nav.js)
   - Over-hero scroll threshold (> 8px) toggles .is-scrolled
   - Language switch (lyct-lang)
   - Fullscreen mobile menu (Esc / backdrop / scroll lock)
   - Active link highlight from body[data-page]
   ========================================================================== */
(function () {
  if (window.__lyBrandNavInit) return;
  window.__lyBrandNavInit = true;

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    var body = document.body;
    var nav = document.querySelector('[data-ly-nav]');

    // 1. Over-hero state on homepage (body[data-nav="over-hero"])
    if (nav && body && body.getAttribute('data-nav') === 'over-hero') {
      nav.classList.add('ly-nav--over-hero');
      var ticking = false;
      function updateScroll() {
        var y = window.pageYOffset || document.documentElement.scrollTop || 0;
        if (y > 8) nav.classList.add('is-scrolled');
        else nav.classList.remove('is-scrolled');
        ticking = false;
      }
      function onScroll() {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(updateScroll);
        }
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      updateScroll();
    }

    // 2. Active page underline from body[data-page]
    var pageKey = body ? body.getAttribute('data-page') : '';
    if (nav && pageKey) {
      var topKey = pageKey.indexOf('services/') === 0 ? 'services' : pageKey;
      var topLink = nav.querySelector('[data-nav-key="' + topKey + '"]');
      if (topLink) {
        topLink.setAttribute('aria-current', 'page');
        topLink.classList.add('is-active');
      }
      if (pageKey.indexOf('services/') === 0) {
        var subLink = nav.querySelector('[data-nav-sub="' + pageKey + '"]');
        if (subLink) subLink.setAttribute('aria-current', 'page');
      }
    }

    // 3. Language switch (shared localStorage key: lyct-lang)
    var langBtns = document.querySelectorAll('[data-ly-lang-toggle]');
    langBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cur = document.documentElement.lang || 'en';
        var next = cur.indexOf('zh') === 0 ? 'en' : 'zh-CN';
        document.documentElement.lang = next;
        try { localStorage.setItem('lyct-lang', next); } catch (e) {}
      });
    });

    // 4. Fullscreen mobile menu
    var menu = document.getElementById('ly-mobile-menu');
    var openBtn = document.querySelector('[data-ly-menu-open]');
    var closeBtn = document.querySelector('[data-ly-menu-close]');

    function setMenu(open) {
      if (!menu) return;
      menu.classList.toggle('is-open', open);
      menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (openBtn) openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
      if (open && closeBtn) closeBtn.focus();
      else if (!open && openBtn) openBtn.focus();
    }

    if (openBtn) openBtn.addEventListener('click', function () { setMenu(true); });
    if (closeBtn) closeBtn.addEventListener('click', function () { setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu && menu.classList.contains('is-open')) {
        setMenu(false);
      }
    });
  });
})();
