/* A private trip link authorises a single read-only trip. Keep it out of query strings. */
(function (global) {
  'use strict';
  var PREFIX = 'lyct-guest-trip-v1:';
  var RETENTION_MS = 30 * 86400000;
  var proofInMemory;
  function valid(token) { return typeof token === 'string' && /^[A-Za-z0-9_-]{64}$/.test(token); }
  // Demo links are recognised only on the same loopback hosts as the booking simulator.
  function demoRef(token) {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || !valid(token)) return null;
    var match = /^Preview_(WEB\d{12})_+$/.exec(token);
    return match && match[1];
  }
  function url(token) {
    if (!valid(token)) return '/trip.html';
    return '/trip.html' + (demoRef(token) ? '?mock=ok' : '') + '#' + token;
  }
  function mockTrip(token) {
    var ref = demoRef(token);
    if (!ref || new URLSearchParams(location.search).get('mock') !== 'ok') return null;
    return { bookingNo: ref, state: 'RECEIVED', orderType: 'CITY_TRIP', originCity: '广州',
      vehicleType: 'COMFORT_SEDAN', estimate: { total: 680, currency: 'CNY' } };
  }

  function proofFor(requestId) {
    if (proofInMemory && proofInMemory.id === requestId) return proofInMemory.proof;
    var key = 'lyct-guest-proof';
    try {
      var saved = JSON.parse(sessionStorage.getItem(key));
      if (saved && saved.id === requestId && /^[A-Za-z0-9_-]{43}$/.test(saved.proof)) {
        proofInMemory = saved;
        return saved.proof;
      }
    } catch (_) {}
    var bytes = global.crypto.getRandomValues(new Uint8Array(32));
    var proof = btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    proofInMemory = { id: requestId, proof: proof };
    try { sessionStorage.setItem(key, JSON.stringify(proofInMemory)); } catch (_) {}
    return proof;
  }

  function plannedEnd(trip) {
    var end = Date.parse(trip.returnTime);
    return Number.isFinite(end) ? end : Date.parse(trip.useTime);
  }

  function storedTrip(key) {
    var row;
    try { row = JSON.parse(localStorage.getItem(key)); } catch (_) {}
    if (!row || !valid(row.token) || key !== PREFIX + row.ref ||
        !Number.isFinite(row.expires) || !Number.isFinite(row.saved)) return null;
    // Legacy rows omitted returnTime. If expiry was over 30 days after saving,
    // the old writer used a future trip date (possibly the return) correctly.
    if (!('returnTime' in row) && row.expires > row.saved + RETENTION_MS) return row;
    var end = plannedEnd(row);
    var expires = (Number.isFinite(end) ? end : row.saved) + RETENTION_MS;
    if (row.expires > expires) {
      row.expires = expires;
      if (expires > Date.now()) {
        try { localStorage.setItem(key, JSON.stringify(row)); } catch (_) {}
      }
    }
    return row;
  }

  function recent() {
    try {
      return Object.keys(localStorage).filter(function (key) { return key.startsWith(PREFIX); }).map(function (key) {
        var row = storedTrip(key);
        if (row && row.expires > Date.now()) return row;
        localStorage.removeItem(key);
        return null;
      }).filter(Boolean).sort(function (a, b) { return b.saved - a.saved; });
    } catch (_) { return []; }
  }

  // The save button distinguishes an expired trip (null) from a failed write (false).
  function remember(receipt) {
    if (!valid(receipt.viewToken) || !receipt.bookingNo) return false;
    var now = Date.now();
    var end = plannedEnd(receipt);
    var key = PREFIX + receipt.bookingNo;
    try {
      var expires = (Number.isFinite(end) ? end : now) + RETENTION_MS;
      if (!Number.isFinite(end)) {
        var existing = storedTrip(key);
        if (existing && existing.token === receipt.viewToken) {
          if (existing.expires > now) return true;
          expires = existing.expires;
        }
      }
      if (expires <= now) { forget(receipt.bookingNo); return null; }
      localStorage.setItem(key, JSON.stringify({
        token: receipt.viewToken, ref: receipt.bookingNo, useTime: receipt.useTime,
        returnTime: receipt.returnTime || null, expires: expires, saved: now
      }));
      recent().filter(function (row) { return row.ref !== receipt.bookingNo; }).slice(11).forEach(function (old) { forget(old.ref); });
      return true;
    } catch (_) { return false; }
  }
  function forget(ref) { try { localStorage.removeItem(PREFIX + ref); } catch (_) {} }
  function iconControl(el, name, label) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    var use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '/assets/booking/icons.svg#' + name);
    svg.setAttribute('class', 'bk-icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.append(use); el.replaceChildren(svg);
    el.setAttribute('aria-label', label); el.title = label;
    el.classList.add('bk-icon-button');
    return el;
  }
  function shareButton(token, zh, className) {
    var wrap = document.createElement('span');
    var btn = document.createElement('button');
    var share = typeof navigator.share === 'function';
    btn.type = 'button'; btn.className = className;
    iconControl(btn, share ? 'share' : 'copy', share ? (zh ? '分享行程链接' : 'Share trip link') : (zh ? '复制行程链接' : 'Copy trip link'));
    var status = document.createElement('span');
    status.className = 'bk-icon-status'; status.setAttribute('role', 'status');
    var href = location.origin + url(token);
    btn.onclick = async function () {
      if (share) {
        try { await navigator.share({url: href}); return; }
        catch (error) { if (error.name === 'AbortError') return; }
      }
      try {
        await navigator.clipboard.writeText(href);
        status.textContent = zh ? '链接已复制' : 'Link copied';
        iconControl(btn, 'check', status.textContent);
      } catch (_) {
        var input = wrap.querySelector('input');
        if (!input) {
          input = document.createElement('input'); input.readOnly = true;
          input.setAttribute('aria-label', zh ? '专属行程链接' : 'Private trip link'); wrap.append(input);
        }
        input.value = href; input.focus(); input.select();
      }
    };
    wrap.append(btn, status); return wrap;
  }
  global.LyctTripLinks = { valid: valid, url: url, mockTrip: mockTrip, proofFor: proofFor, recent: recent, remember: remember, forget: forget, shareButton: shareButton, iconControl: iconControl };
})(window);
