/* ==========================================================================
   LyctRides · 2026 Unified Navigation Behavior (assets/brand-nav.js)
   - Over-hero scroll threshold (> 8px) toggles .is-scrolled
   - Language switch (lyct-lang)
   - Service disclosure, mobile drawer and keyboard focus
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
        nav.classList.toggle('is-scrolled', y > 8);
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
        topLink.setAttribute('aria-current', topKey === pageKey ? 'page' : 'true');
        topLink.classList.add('is-active');
      }
      if (pageKey.indexOf('services/') === 0) {
        var subLink = nav.querySelector('[data-nav-sub="' + pageKey + '"]');
        if (subLink) subLink.setAttribute('aria-current', 'page');
      }
    }

    var dropdown = nav && nav.querySelector('.ly-nav__dropdown');
    if (dropdown) {
      var toggle = dropdown.querySelector('[data-ly-services-toggle]');
      var serviceLinks = dropdown.querySelectorAll('.ly-nav__dropdown-item');
      var pinned = false;
      function setServices(open) {
        dropdown.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        if (!open) pinned = false;
      }
      dropdown.addEventListener('pointerenter', function (event) {
        if (event.pointerType === 'mouse') setServices(true);
      });
      dropdown.addEventListener('pointerleave', function () {
        if (!pinned && !dropdown.contains(document.activeElement)) setServices(false);
      });
      toggle.addEventListener('click', function () {
        pinned = !pinned;
        setServices(pinned);
      });
      dropdown.addEventListener('focusout', function (event) {
        if (!dropdown.contains(event.relatedTarget)) setServices(false);
      });
      document.addEventListener('pointerdown', function (event) {
        if (!dropdown.contains(event.target)) setServices(false);
      });
      dropdown.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && dropdown.classList.contains('is-open')) {
          event.preventDefault();
          setServices(false);
          toggle.focus();
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setServices(true);
          var index = Array.prototype.indexOf.call(serviceLinks, document.activeElement);
          var offset = event.key === 'ArrowDown' ? 1 : -1;
          var next = index < 0 ? (offset > 0 ? 0 : serviceLinks.length - 1) : (index + offset + serviceLinks.length) % serviceLinks.length;
          serviceLinks[next].focus();
        }
      });
    }

    // Published pages have crawlable alternate URLs. Form pages switch in place
    // so editing a ride before switching languages does not discard its fields.
    var html = document.documentElement;
    var formLocales = document.getElementById('site-form-locales');
    var formMeta = formLocales && JSON.parse(formLocales.textContent);
    var langBtns = document.querySelectorAll('[data-ly-lang-toggle]');
    function remember(lang) {
      try { localStorage.setItem('lyct-lang', lang); } catch (_) {}
    }
    function localizeLinks(lang) {
      var prefix = lang === 'zh-CN' ? '/zh-cn' : '';
      document.querySelectorAll('[data-site-link]').forEach(function (link) {
        link.setAttribute('href', prefix + link.getAttribute('data-site-link'));
      });
    }
    localizeLinks(html.lang);
    if (langBtns[0] && langBtns[0].matches('a[href]')) remember(html.lang);

    langBtns.forEach(function (control) {
      var isLink = control.matches('a[href]');
      function updateLabel() {
        var chinese = html.lang === 'zh-CN';
        control.setAttribute('aria-label', chinese ? '切换到英文' : 'Switch to Chinese');
        if (isLink && formMeta) {
          var nextLocale = chinese ? 'en' : 'zh-CN';
          control.pathname = new URL(formMeta[nextLocale].url).pathname;
          control.hreflang = nextLocale;
        }
        if (isLink) {
          control.search = location.search;
          control.hash = location.hash;
        }
      }
      updateLabel();
      control.addEventListener('click', function (event) {
        var next = html.lang === 'zh-CN' ? 'en' : 'zh-CN';
        if (isLink) {
          updateLabel();
          if (!formMeta || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          // Change only the pathname so campaign parameters and section links survive.
          history.replaceState(history.state, '', control.pathname + location.search + location.hash);
          event.preventDefault();
          var metadata = formMeta[next];
          document.title = metadata.title;
          document.querySelector('[name="description"]').content = metadata.description;
          document.querySelector('[rel="canonical"]').href = metadata.url;
          document.querySelector('[property="og:title"]').content = metadata.title;
          document.querySelector('[property="og:description"]').content = metadata.description;
          document.querySelector('[property="og:url"]').content = metadata.url;
          document.querySelector('[property="og:locale"]').content = next === 'en' ? 'en_US' : 'zh_CN';
          document.querySelector('[property="og:locale:alternate"]').content = next === 'en' ? 'zh_CN' : 'en_US';
          var schema = document.querySelector('[type="application/ld+json"]');
          var graph = JSON.parse(schema.textContent);
          var page = graph['@graph'].find(function (entry) { return entry['@id'].endsWith('#page'); });
          Object.assign(page, {
            '@id': metadata.url + '#page',
            url: metadata.url,
            name: metadata.title,
            description: metadata.description,
            inLanguage: next,
          });
          schema.textContent = JSON.stringify(graph);
        }
        html.lang = next;
        remember(next);
        localizeLinks(next);
        updateLabel();
      });
    });

    // 4. Mobile navigation
    var menu = document.getElementById('ly-mobile-menu');
    var openBtn = document.querySelector('[data-ly-menu-open]');
    var closeBtn = document.querySelector('[data-ly-menu-close]');
    var backdrop = document.querySelector('[data-ly-menu-backdrop]');
    var mobileServices = document.querySelector('[data-ly-mobile-services]');
    var sublist = document.getElementById('ly-mobile-services');
    var originalOverflow = '';
    if (menu && openBtn && closeBtn) {
      menu.setAttribute('aria-hidden', 'true');
      menu.setAttribute('inert', '');
      openBtn.setAttribute('aria-expanded', 'false');
      document.documentElement.classList.add('ly-nav-ready');
    }

    function setMobileServices(open) {
      if (!mobileServices || !sublist) return;
      mobileServices.setAttribute('aria-expanded', String(open));
      sublist.hidden = !open;
    }
    if (mobileServices) mobileServices.addEventListener('click', function () {
      setMobileServices(sublist.hidden);
    });
    if (menu && pageKey) {
      var mobileActive = Array.from(menu.querySelectorAll('.ly-mobile-menu__link, .ly-mobile-menu__sublink')).find(function (link) {
        var activePath = pageKey === 'booking' ? '/book.html' : '/' + pageKey + '.html';
        return link.origin === location.origin && link.pathname.replace(/^\/zh-cn(?=\/)/, '') === activePath;
      });
      if (mobileActive) mobileActive.setAttribute('aria-current', 'page');
    }

    function setMenu(open, restoreFocus) {
      if (!menu || menu.classList.contains('is-open') === open) return;
      if (open) originalOverflow = document.body.style.overflow;
      if (!open && restoreFocus !== false && openBtn) openBtn.focus({preventScroll: true});
      menu.classList.toggle('is-open', open);
      menu.toggleAttribute('inert', !open);
      menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (backdrop) backdrop.hidden = !open;
      if (openBtn) openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : originalOverflow;
      if (open) setMobileServices(pageKey.indexOf('services/') === 0);
      if (open && closeBtn) closeBtn.focus({preventScroll: true});
    }

    if (openBtn) openBtn.addEventListener('click', function (event) { event.preventDefault(); setMenu(true); });
    if (closeBtn) closeBtn.addEventListener('click', function (event) { event.preventDefault(); setMenu(false); });
    if (backdrop) backdrop.addEventListener('click', function () { setMenu(false); });
    window.addEventListener('pageshow', function () { setMenu(false, false); });
    var desktop = window.matchMedia('(min-width: 1024px)');
    desktop.addEventListener('change', function () {
      if (desktop.matches) setMenu(false, false);
    });
    document.addEventListener('keydown', function (e) {
      if (!menu || !menu.classList.contains('is-open')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenu(false);
      } else if (e.key === 'Tab') {
        var controls = Array.from(menu.querySelectorAll('a[href], button')).filter(function (el) { return el.getClientRects().length; });
        var first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  });
})();
