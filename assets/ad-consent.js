/* Loaded after the booking entry script has removed private URL fields. */
(function () {
  'use strict';
  var key = 'lyct-ad-consent';
  var version = document.currentScript.dataset.version;
  var tagId = 'AW-18319511179';
  var controls = document.querySelector('[data-ad-controls]');
  var tagFrame = null;
  var storageBlocked = false;

  function choice(checkWritable) {
    if (storageBlocked) return null;
    try {
      var raw = localStorage.getItem(key);
      var record = JSON.parse(raw);
      // A readable stale grant is insufficient when the visitor cannot revoke it.
      if (checkWritable && record && record.choice === 'granted') localStorage.setItem(key, raw);
      return record && record.v === version && ['granted', 'denied'].includes(record.choice) ? record.choice : null;
    } catch (_) { storageBlocked = true; return null; }
  }

  function granted() { return choice() === 'granted'; }
  window.LyctAdConsent = { granted: granted };

  function syncTag() {
    if (!granted()) {
      if (tagFrame) {
        tagFrame.contentWindow['ga-disable-' + tagId] = true;
        tagFrame.remove();
        tagFrame = null;
        delete window.gtag;
        delete window.dataLayer;
      }
      return;
    }
    if (tagFrame || location.pathname === '/trip.html') return;
    // Keep the vendor's listeners disposable without reloading a guest's active form.
    tagFrame = document.createElement('iframe');
    tagFrame.hidden = true;
    tagFrame.title = 'Google Ads';
    tagFrame.referrerPolicy = 'no-referrer';
    document.body.appendChild(tagFrame);
    var tagDocument = tagFrame.contentDocument;
    var policy = tagDocument.createElement('meta');
    policy.name = 'referrer';
    policy.content = 'no-referrer';
    tagDocument.head.appendChild(policy);
    window.dataLayer = tagFrame.contentWindow.dataLayer = [];
    window.gtag = tagFrame.contentWindow.gtag = function () {
      if (granted()) window.dataLayer.push(arguments);
    };
    var options = { page_location: location.origin + location.pathname, page_referrer: '', allow_enhanced_conversions: false };
    window.gtag('js', new Date());
    window.gtag('set', options);
    window.gtag('config', tagId, options);
    var script = tagDocument.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + tagId;
    tagDocument.head.appendChild(script);
  }

  function refresh() {
    var selected = choice(true);
    if (controls) {
      controls.querySelectorAll('[data-ad-choice]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.adChoice === (selected || 'denied')));
      });
      controls.querySelector('[data-ad-on]').hidden = selected !== 'granted';
      controls.querySelector('[data-ad-off]').hidden = selected === 'granted';
      controls.querySelector('[data-ad-storage-error]').hidden = !storageBlocked;
    }
    syncTag();
  }
  if (controls) controls.addEventListener('click', function (event) {
    var button = event.target.closest('[data-ad-choice]');
    if (!button) return;
    try {
      localStorage.setItem(key, JSON.stringify({ v: version, choice: button.dataset.adChoice, at: new Date().toISOString() }));
      storageBlocked = false;
    } catch (_) {
      storageBlocked = true;
      try { localStorage.removeItem(key); } catch (_) { /* Read-only store. */ }
    }
    refresh();
  });
  window.addEventListener('storage', function (event) {
    if (event.key === key || event.key === null) refresh();
  });
  window.addEventListener('pageshow', function (event) { if (event.persisted) refresh(); });
  refresh();
})();
