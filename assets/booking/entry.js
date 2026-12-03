// Import old shared booking URLs before any third-party script can read location.
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
  var confirmed = location.hash === '#confirmed';
  var preview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && qs.get('mock');
  var modes = ['ok','1','off','pending','error','lead_time','throttled','too_many','price_changed',
    'price_to_pending','pending_to_price','token_expired','slow_token'];
  var clean = location.pathname + (modes.includes(preview) ? '?mock=' + preview : '') + (confirmed ? '#confirmed' : '');
  if (location.pathname + location.search + location.hash !== clean) history.replaceState(null, '', clean);

  try {
    if (qs.get('new') === '1') {
      ['lyct-booking-draft','lyct-booking-confirmed','lyct-booking-progress','lyct-booking-preview-sample'].forEach(function (key) {
        sessionStorage.removeItem(key);
      });
      return;
    }
    var tParam = qs.get('t'), atParam = qs.get('at'), oParam = qs.get('o');
    if (tParam && atParam && oParam) {
      var stored;
      try { stored = JSON.parse(sessionStorage.getItem('lyct-booking-draft')); } catch (_) {}
      function restorePoint(address, city, saved, fallbackCity) {
        var matches = saved && saved.address === address && (!city || saved.city === city);
        return { address: address, city: city || (matches && saved.city) || fallbackCity,
          lat: matches ? saved.lat : null, lng: matches ? saved.lng : null };
      }
      var origin = restorePoint(oParam, qs.get('oc'), stored && stored.origin, '广州');
      var dParam = qs.get('d');
      var dest = dParam ? restorePoint(dParam, qs.get('dc'), stored && stored.dest, origin.city) : null;
      var migrated = {
        orderType: tParam,
        airportId: qs.get('airport') || (stored && stored.orderType === tParam &&
          stored.origin && stored.origin.address === oParam && (stored.dest ? stored.dest.address : null) === dParam ? stored.airportId : null),
        useTime: atParam,
        origin: origin,
        dest: dest,
        direction: qs.get('dir') || 'ONE_WAY',
        returnTime: qs.get('rt') || null,
      };
      sessionStorage.setItem('lyct-booking-draft', JSON.stringify(migrated));
    }
  } catch (_) { /* The booking entry remains available when tab storage is blocked. */ }
})();

// Start measurement only after the private query and fragment have left the address bar.
(function () {
  'use strict';
  var page = location.origin + location.pathname;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('set', { page_location: page, page_referrer: '', allow_enhanced_conversions: false });
  window.gtag('config', 'AW-18319511179', { page_location: page, page_referrer: '' });
  var script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=AW-18319511179';
  document.head.appendChild(script);
})();
