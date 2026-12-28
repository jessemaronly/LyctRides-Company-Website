/* ==========================================================================
   Lyctrides · Sitewide Draggable Apple Liquid Glass Contact Capsule
   - Visible across every page (default bottom-right)
   - Desktop mouse hover expands QR codes & contact details without clicking
   - Touch / keyboard activation toggles open; Escape & outside press dismiss
   - Free viewport dragging (mouse + touch) persisted per session
   - Four-quadrant viewport-clamped popover placement
   ========================================================================== */
(function () {
  'use strict';

  if (window.__lyContactCapsuleInit) return;
  window.__lyContactCapsuleInit = true;

  var STORAGE_KEY = 'lyct-fab-pos-v1';
  var MARGIN = 12;
  var DRAG_THRESHOLD = 6;
  var HOVER_OPEN_DELAY = 85;
  var HOVER_CLOSE_DELAY = 240;

  var PHONE_DISPLAY = '+86 158 2291 8415';
  var PHONE_HREF = 'tel:+8615822918415';
  var EMAIL_DISPLAY = 'bd@lyctai.com';
  var EMAIL_HREF = 'mailto:bd@lyctai.com';
  var QR_WECHAT = '/assets/img/qr-wechat-20261227.png';
  var QR_WHATSAPP = '/assets/img/qr-whatsapp-20261227.png';

  function isZh() {
    return /^(zh|cn)/i.test(document.documentElement.lang || '');
  }

  function t(en, zh) {
    return isZh() ? zh : en;
  }

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  function svgEl(viewBox, width, height, paths, cls) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    if (cls) svg.setAttribute('class', cls);
    paths.forEach(function (spec) {
      var node = document.createElementNS(ns, spec[0]);
      var attrs = spec[1];
      Object.keys(attrs).forEach(function (k) {
        node.setAttribute(k, attrs[k]);
      });
      svg.appendChild(node);
    });
    return svg;
  }

  function gripIcon() {
    return svgEl('0 0 10 16', 10, 16, [
      ['circle', { cx: '3', cy: '3.5', r: '1.1', fill: 'currentColor', stroke: 'none' }],
      ['circle', { cx: '7', cy: '3.5', r: '1.1', fill: 'currentColor', stroke: 'none' }],
      ['circle', { cx: '3', cy: '8', r: '1.1', fill: 'currentColor', stroke: 'none' }],
      ['circle', { cx: '7', cy: '8', r: '1.1', fill: 'currentColor', stroke: 'none' }],
      ['circle', { cx: '3', cy: '12.5', r: '1.1', fill: 'currentColor', stroke: 'none' }],
      ['circle', { cx: '7', cy: '12.5', r: '1.1', fill: 'currentColor', stroke: 'none' }]
    ], 'ly-fab__grip');
  }

  function qrGlyphIcon() {
    return svgEl('0 0 20 20', 17, 17, [
      ['rect', { x: '2.5', y: '2.5', width: '5.5', height: '5.5', rx: '1.2' }],
      ['rect', { x: '12', y: '2.5', width: '5.5', height: '5.5', rx: '1.2' }],
      ['rect', { x: '2.5', y: '12', width: '5.5', height: '5.5', rx: '1.2' }],
      ['path', { d: 'M12 12h2.2v2.2H12zM15.3 15.3h2.2v2.2h-2.2zM15.3 12h2.2M12 15.3v2.2' }]
    ], 'ly-fab__icon');
  }

  function phoneIcon() {
    return svgEl('0 0 24 24', 16, 16, [
      ['path', { d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z' }]
    ], 'ly-fab__row-icon');
  }

  function mailIcon() {
    return svgEl('0 0 24 24', 16, 16, [
      ['rect', { x: '3', y: '5', width: '18', height: '14', rx: '2' }],
      ['path', { d: 'm3 7 9 6 9-6' }]
    ], 'ly-fab__row-icon');
  }

  function copyIcon() {
    return svgEl('0 0 24 24', 15, 15, [
      ['rect', { x: '9', y: '9', width: '11', height: '11', rx: '2' }],
      ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }]
    ], 'ly-fab__copy-svg ly-fab__copy-svg--copy');
  }

  function checkIcon() {
    return svgEl('0 0 24 24', 15, 15, [
      ['path', { d: 'M20 6 9 17l-5-5' }]
    ], 'ly-fab__copy-svg ly-fab__copy-svg--check');
  }

  function closeIcon() {
    return svgEl('0 0 24 24', 14, 14, [
      ['path', { d: 'M18 6 6 18M6 6l12 12' }]
    ]);
  }

  function bilingual(enText, zhText) {
    var frag = document.createDocumentFragment();
    var en = document.createElement('span');
    en.className = 'lang-en';
    en.textContent = enText;
    var zh = document.createElement('span');
    zh.className = 'lang-cn';
    zh.textContent = zhText;
    frag.appendChild(en);
    frag.appendChild(zh);
    return frag;
  }

  function legacyCopy(text) {
    var prev = document.activeElement;
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'ly-fab__sr-copy';
    document.body.appendChild(ta);
    ta.select();
    try { ta.setSelectionRange(0, text.length); } catch (_) {}
    try {
      return document.execCommand('copy');
    } catch (_) {
      return false;
    } finally {
      ta.remove();
      if (prev && typeof prev.focus === 'function') prev.focus({ preventScroll: true });
    }
  }

  ready(function () {
    if (!document.body || document.querySelector('[data-ly-contact-capsule]')) return;

    // ── Build DOM (pill precedes popover so keyboard Tab moves into open card) ──
    var root = document.createElement('aside');
    root.className = 'ly-fab';
    root.setAttribute('data-ly-contact-capsule', '');
    root.setAttribute('aria-label', t('24/7 Concierge contact', '24 小时客服联系'));

    // Pill trigger (also drag handle)
    var pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'ly-fab__pill';
    pill.setAttribute('aria-expanded', 'false');
    pill.setAttribute('aria-controls', 'ly-fab-popover');
    pill.appendChild(gripIcon());
    pill.appendChild(qrGlyphIcon());
    var pillLabel = document.createElement('span');
    pillLabel.className = 'ly-fab__pill-label';
    pillLabel.appendChild(bilingual('Concierge', '联系客服'));
    pill.appendChild(pillLabel);
    var pillDot = document.createElement('span');
    pillDot.className = 'ly-fab__pill-dot';
    pillDot.setAttribute('aria-hidden', 'true');
    pill.appendChild(pillDot);

    // Popover card
    var popover = document.createElement('div');
    popover.id = 'ly-fab-popover';
    popover.className = 'ly-fab__popover';
    popover.setAttribute('role', 'region');
    popover.setAttribute('aria-labelledby', 'ly-fab-heading');
    popover.setAttribute('data-v', 'top');
    popover.setAttribute('data-h', 'right');
    popover.setAttribute('aria-hidden', 'true');
    popover.inert = true;

    var head = document.createElement('div');
    head.className = 'ly-fab__head';
    var heading = document.createElement('p');
    heading.id = 'ly-fab-heading';
    heading.className = 'ly-fab__title';
    var dot = document.createElement('span');
    dot.className = 'ly-fab__dot';
    dot.setAttribute('aria-hidden', 'true');
    heading.appendChild(dot);
    heading.appendChild(bilingual('24/7 Concierge', '24 小时客服'));

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ly-fab__close';
    closeBtn.setAttribute('aria-label', t('Close contact card', '关闭联系卡片'));
    var closeGlyph = document.createElement('span');
    closeGlyph.className = 'ly-fab__close-circle';
    closeGlyph.appendChild(closeIcon());
    closeBtn.appendChild(closeGlyph);
    head.appendChild(heading);
    head.appendChild(closeBtn);

    // QR grid
    var qrGrid = document.createElement('div');
    qrGrid.className = 'ly-fab__qr-grid';

    var qrImgs = [];

    function makeQrTile(channel, src, enLabel, zhLabel, enAlt, zhAlt) {
      var figure = document.createElement('figure');
      figure.className = 'ly-fab__qr ly-fab__qr--' + channel;
      var frame = document.createElement('div');
      frame.className = 'ly-fab__qr-frame';
      var img = document.createElement('img');
      img.src = src;
      img.width = 124;
      img.height = 124;
      img.decoding = 'async';
      img.loading = 'lazy';
      img.draggable = false;
      img.setAttribute('data-alt-en', enAlt);
      img.setAttribute('data-alt-zh', zhAlt);
      img.alt = t(enAlt, zhAlt);
      qrImgs.push(img);
      frame.appendChild(img);

      var caption = document.createElement('figcaption');
      caption.className = 'ly-fab__qr-label';
      if (zhLabel) caption.appendChild(bilingual(enLabel, zhLabel));
      else caption.textContent = enLabel;

      figure.appendChild(frame);
      figure.appendChild(caption);
      return figure;
    }

    qrGrid.appendChild(makeQrTile('whatsapp', QR_WHATSAPP, 'WhatsApp', null, 'WhatsApp QR code', 'WhatsApp 二维码'));
    qrGrid.appendChild(makeQrTile('wechat', QR_WECHAT, 'WeChat', '微信', 'WeChat QR code', '微信二维码'));

    // Contact rows
    var rows = document.createElement('div');
    rows.className = 'ly-fab__contacts';

    function makeContactRow(id, href, displayText, iconNode, enCopyLabel, zhCopyLabel, enDone, zhDone) {
      var row = document.createElement('div');
      row.className = 'ly-fab__contact-row';

      var link = document.createElement('a');
      link.href = href;
      link.className = 'ly-fab__contact-link';
      link.appendChild(iconNode);
      var value = document.createElement('span');
      value.id = id;
      value.className = 'ly-fab__contact-text';
      value.textContent = displayText;
      link.appendChild(value);

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'ly-fab__copy';
      copyBtn.setAttribute('command', '--copy');
      copyBtn.setAttribute('commandfor', id);
      copyBtn.setAttribute('data-copy-en', enCopyLabel);
      copyBtn.setAttribute('data-copy-zh', zhCopyLabel);
      copyBtn.setAttribute('data-done-en', enDone);
      copyBtn.setAttribute('data-done-zh', zhDone);
      copyBtn.setAttribute('aria-label', t(enCopyLabel, zhCopyLabel));
      var copyBadge = document.createElement('span');
      copyBadge.className = 'ly-fab__copy-box';
      copyBadge.appendChild(copyIcon());
      copyBadge.appendChild(checkIcon());
      copyBtn.appendChild(copyBadge);

      row.appendChild(link);
      row.appendChild(copyBtn);
      return row;
    }

    rows.appendChild(makeContactRow(
      'ly-fab-phone', PHONE_HREF, PHONE_DISPLAY, phoneIcon(),
      'Copy phone number', '复制联系电话', 'Phone copied', '已复制电话'
    ));
    rows.appendChild(makeContactRow(
      'ly-fab-email', EMAIL_HREF, EMAIL_DISPLAY, mailIcon(),
      'Copy email address', '复制联系邮箱', 'Email copied', '已复制邮箱'
    ));

    var statusEl = document.createElement('span');
    statusEl.className = 'ly-fab__status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');

    popover.appendChild(head);
    popover.appendChild(qrGrid);
    popover.appendChild(rows);
    popover.appendChild(statusEl);

    root.appendChild(pill);
    root.appendChild(popover);
    document.body.appendChild(root);

    // ── Copy logic (Invoker Commands + click fallback, VoiceOver dedupe) ───
    var copyTimers = new WeakMap();
    var statusTimer = null;
    var lastAnnouncement = '';

    function reportCopy(button, ok) {
      clearTimeout(copyTimers.get(button));
      clearTimeout(statusTimer);
      button.removeAttribute('data-copied');
      button.removeAttribute('data-failed');
      void button.offsetWidth;
      button.setAttribute(ok ? 'data-copied' : 'data-failed', '');

      var msg = ok
        ? t(button.getAttribute('data-done-en') || 'Copied', button.getAttribute('data-done-zh') || '已复制')
        : t('Copy failed', '复制失败');
      if (msg === lastAnnouncement) msg += '\u00A0';
      lastAnnouncement = msg;
      statusEl.textContent = '';
      statusEl.setAttribute('data-state', ok ? 'ok' : 'err');
      requestAnimationFrame(function () {
        statusEl.textContent = msg;
      });

      copyTimers.set(button, setTimeout(function () {
        button.removeAttribute('data-copied');
        button.removeAttribute('data-failed');
      }, 1800));
      statusTimer = setTimeout(function () {
        statusEl.textContent = '';
        statusEl.removeAttribute('data-state');
      }, 2000);
    }

    function performCopy(button, target) {
      if (!button || !target) return;
      var text = (target.textContent || '').trim();
      if (!text) return;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(function () {
          reportCopy(button, true);
        }, function () {
          reportCopy(button, legacyCopy(text));
        });
      } else {
        reportCopy(button, legacyCopy(text));
      }
    }

    if ('CommandEvent' in window) {
      root.addEventListener('command', function (event) {
        if (event.command === '--copy') performCopy(event.source, event.target);
      }, true);
    } else {
      root.addEventListener('click', function (event) {
        if (event.defaultPrevented) return;
        var btn = event.target.closest('button[command="--copy"]');
        if (!btn || !root.contains(btn)) return;
        var target = document.getElementById(btn.getAttribute('commandfor'));
        performCopy(btn, target);
      });
    }

    // ── State: Open / Close & Four-Quadrant Placement ──────────────────────
    var isOpen = false;
    var pinned = false;
    var openTimer = null;
    var closeTimer = null;
    var hasCustomPos = false;
    var savedRatio = null;
    var dismissedUntilLeave = false;

    function viewportSize() {
      var vv = window.visualViewport;
      if (vv && vv.width > 0 && vv.height > 0) {
        return { w: Math.round(vv.width), h: Math.round(vv.height) };
      }
      return {
        w: document.documentElement.clientWidth || window.innerWidth,
        h: window.innerHeight || document.documentElement.clientHeight
      };
    }

    function updatePopoverPlacement() {
      var vp = viewportSize();
      var pillRect = pill.getBoundingClientRect();
      // Measure unscaled layout box so closed scale(0.95) never skews clamping
      var popW = popover.offsetWidth || Math.min(312, vp.w - 24);
      var popH = popover.offsetHeight || 336;

      var spaceAbove = pillRect.top - MARGIN;
      var spaceBelow = vp.h - pillRect.bottom - MARGIN;
      var openAbove = spaceAbove >= popH + 12 || spaceAbove >= spaceBelow;
      popover.setAttribute('data-v', openAbove ? 'top' : 'bottom');

      var pillCenterX = pillRect.left + pillRect.width / 2;
      var alignRight = pillCenterX >= vp.w / 2;
      popover.setAttribute('data-h', alignRight ? 'right' : 'left');

      var rawLeft = alignRight ? (pillRect.right - popW) : pillRect.left;
      var clampedLeft = Math.max(MARGIN, Math.min(vp.w - popW - MARGIN, rawLeft));
      var shiftX = Math.round(clampedLeft - rawLeft);
      popover.style.setProperty('--ly-fab-shift-x', shiftX + 'px');
    }

    function setOpen(next, opts) {
      opts = opts || {};
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      if (next) {
        updatePopoverPlacement();
        isOpen = true;
        if (opts.pin) pinned = true;
        popover.inert = false;
        popover.setAttribute('aria-hidden', 'false');
        root.classList.add('is-open');
        pill.setAttribute('aria-expanded', 'true');
        popover.querySelectorAll('img[loading="lazy"]').forEach(function (img) {
          img.setAttribute('loading', 'eager');
        });
      } else {
        // Move focus back before hiding/inerting popover (avoids WAI-ARIA aria-hidden warning)
        if (opts.returnFocus || popover.contains(document.activeElement)) {
          pill.focus({ preventScroll: true });
        }
        isOpen = false;
        pinned = false;
        root.classList.remove('is-open');
        pill.setAttribute('aria-expanded', 'false');
        popover.setAttribute('aria-hidden', 'true');
        popover.inert = true;
      }
    }

    function scheduleOpen() {
      clearTimeout(closeTimer);
      if (isOpen || dismissedUntilLeave || openTimer) return;
      openTimer = setTimeout(function () {
        openTimer = null;
        if (!dragging && !dismissedUntilLeave) setOpen(true);
      }, HOVER_OPEN_DELAY);
    }

    function hasKeyboardFocus() {
      try {
        return !!root.querySelector(':focus-visible');
      } catch (_) {
        return root.contains(document.activeElement);
      }
    }

    function scheduleClose() {
      clearTimeout(openTimer);
      openTimer = null;
      if (!isOpen || pinned) return;
      clearTimeout(closeTimer);
      closeTimer = setTimeout(function () {
        closeTimer = null;
        if (!root.matches(':hover') && !hasKeyboardFocus()) {
          setOpen(false);
        }
      }, HOVER_CLOSE_DELAY);
    }

    // Mouse hover opens automatically (no click required) + liquid specular light tracking
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function trackGlassLight(el, varX, varY, event) {
      if (reduceMotion || event.pointerType !== 'mouse') return;
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var x = Math.round(((event.clientX - rect.left) / rect.width) * 100);
      var y = Math.round(((event.clientY - rect.top) / rect.height) * 100);
      el.style.setProperty(varX, Math.max(0, Math.min(100, x)) + '%');
      el.style.setProperty(varY, Math.max(0, Math.min(100, y)) + '%');
    }

    pill.addEventListener('pointermove', function (event) {
      if (!dragging) trackGlassLight(root, '--ly-fab-mx', '--ly-fab-my', event);
    });

    popover.addEventListener('pointermove', function (event) {
      if (isOpen) trackGlassLight(popover, '--ly-pop-mx', '--ly-pop-my', event);
    });

    root.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'mouse' && !dragging) {
        dismissedUntilLeave = false;
        scheduleOpen();
      }
    });

    root.addEventListener('pointerleave', function (event) {
      if (event.pointerType === 'mouse' && !dragging) {
        dismissedUntilLeave = false;
        scheduleClose();
      }
    });

    // Keyboard focus & Escape support
    root.addEventListener('focusout', function (event) {
      if (!root.contains(event.relatedTarget) && !root.matches(':hover')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && isOpen) {
        event.preventDefault();
        dismissedUntilLeave = true;
        setOpen(false, { returnFocus: true });
      }
    });

    document.addEventListener('pointerdown', function (event) {
      if (isOpen && !root.contains(event.target)) {
        setOpen(false);
      }
    });

    closeBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      dismissedUntilLeave = true;
      setOpen(false, { returnFocus: true });
    });

    // ── Free Dragging + Velocity Jelly Physics + Session Position Persistence ──
    var dragging = false;
    var activePointerId = null;
    var startClientX = 0;
    var startClientY = 0;
    var lastClientX = 0;
    var lastClientY = 0;
    var originLeft = 0;
    var originTop = 0;
    var suppressNextClick = false;
    var settleTimer = null;

    function resetDragJelly() {
      root.style.setProperty('--ly-drag-sx', '1');
      root.style.setProperty('--ly-drag-sy', '1');
      root.style.setProperty('--ly-drag-skew', '0deg');
    }

    function clampPos(left, top) {
      var vp = viewportSize();
      var rect = pill.getBoundingClientRect();
      var w = rect.width || 136;
      var h = rect.height || 46;
      var maxX = Math.max(MARGIN, vp.w - w - MARGIN);
      var maxY = Math.max(MARGIN, vp.h - h - MARGIN);
      return {
        left: Math.max(MARGIN, Math.min(maxX, Math.round(left))),
        top: Math.max(MARGIN, Math.min(maxY, Math.round(top))),
        maxX: maxX,
        maxY: maxY
      };
    }

    function applyPos(left, top) {
      var c = clampPos(left, top);
      root.style.left = c.left + 'px';
      root.style.top = c.top + 'px';
      root.style.right = 'auto';
      root.style.bottom = 'auto';
      hasCustomPos = true;
      return c;
    }

    function saveRatio(clamped) {
      var rangeX = Math.max(1, clamped.maxX - MARGIN);
      var rangeY = Math.max(1, clamped.maxY - MARGIN);
      savedRatio = {
        rx: Math.max(0, Math.min(1, (clamped.left - MARGIN) / rangeX)),
        ry: Math.max(0, Math.min(1, (clamped.top - MARGIN) / rangeY))
      };
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(savedRatio));
      } catch (_) {}
    }

    function applySavedRatio() {
      if (!savedRatio) return;
      var vp = viewportSize();
      var rect = pill.getBoundingClientRect();
      var w = rect.width || 136;
      var h = rect.height || 46;
      var maxX = Math.max(MARGIN, vp.w - w - MARGIN);
      var maxY = Math.max(MARGIN, vp.h - h - MARGIN);
      var left = MARGIN + savedRatio.rx * Math.max(0, maxX - MARGIN);
      var top = MARGIN + savedRatio.ry * Math.max(0, maxY - MARGIN);
      applyPos(left, top);
    }

    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.rx === 'number' && typeof parsed.ry === 'number' &&
            Number.isFinite(parsed.rx) && Number.isFinite(parsed.ry)) {
          savedRatio = parsed;
          applySavedRatio();
        }
      }
    } catch (_) {}

    function onPointerMove(event) {
      if (activePointerId !== event.pointerId) return;
      var dx = event.clientX - startClientX;
      var dy = event.clientY - startClientY;
      if (!dragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        dragging = true;
        suppressNextClick = true;
        clearTimeout(settleTimer);
        root.classList.remove('is-settling');
        if (isOpen) setOpen(false);
        root.classList.add('is-dragging');
        lastClientX = event.clientX;
        lastClientY = event.clientY;
      }
      applyPos(originLeft + dx, originTop + dy);
      if (!reduceMotion) {
        var vx = event.clientX - lastClientX;
        var vy = event.clientY - lastClientY;
        lastClientX = event.clientX;
        lastClientY = event.clientY;
        var stretchX = Math.max(-0.075, Math.min(0.075, (Math.abs(vx) - Math.abs(vy)) * 0.0045));
        var sx = (1.04 + stretchX).toFixed(3);
        var sy = (1.04 - stretchX * 0.9).toFixed(3);
        var skew = Math.max(-4.5, Math.min(4.5, vx * -0.18)).toFixed(2);
        root.style.setProperty('--ly-drag-sx', sx);
        root.style.setProperty('--ly-drag-sy', sy);
        root.style.setProperty('--ly-drag-skew', skew + 'deg');
      }
    }

    function finishDrag(event) {
      if (activePointerId !== event.pointerId) return;
      activePointerId = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      try {
        if (pill.hasPointerCapture && pill.hasPointerCapture(event.pointerId)) {
          pill.releasePointerCapture(event.pointerId);
        }
      } catch (_) {}
      // On pointercancel no click fires, so clear suppressNextClick immediately
      if (event.type === 'pointercancel') suppressNextClick = false;
      if (!dragging) return;
      dragging = false;
      dismissedUntilLeave = true;
      root.classList.remove('is-dragging');
      resetDragJelly();
      var curLeft = parseFloat(root.style.left);
      var curTop = parseFloat(root.style.top);
      var rect = (!Number.isFinite(curLeft) || !Number.isFinite(curTop)) ? pill.getBoundingClientRect() : null;
      var clamped = applyPos(
        Number.isFinite(curLeft) ? curLeft : rect.left,
        Number.isFinite(curTop) ? curTop : rect.top
      );
      saveRatio(clamped);
      if (!reduceMotion) {
        root.classList.remove('is-settling');
        void pill.offsetWidth;
        root.classList.add('is-settling');
        clearTimeout(settleTimer);
        settleTimer = setTimeout(function () {
          root.classList.remove('is-settling');
        }, 560);
      }
    }

    root.addEventListener('dragstart', function (event) {
      event.preventDefault();
    });

    pill.addEventListener('pointerdown', function (event) {
      if (activePointerId !== null || event.isPrimary === false) return;
      if (event.button && event.button !== 0) return;
      if (event.pointerType === 'mouse') event.preventDefault();
      activePointerId = event.pointerId;
      startClientX = event.clientX;
      startClientY = event.clientY;
      var rect = pill.getBoundingClientRect();
      originLeft = rect.left;
      originTop = rect.top;
      dragging = false;
      suppressNextClick = false;
      try { pill.setPointerCapture(event.pointerId); } catch (_) {}
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', finishDrag);
    });

    pill.addEventListener('click', function (event) {
      if (suppressNextClick) {
        suppressNextClick = false;
        event.preventDefault();
        return;
      }
      if (isOpen) {
        dismissedUntilLeave = true;
        setOpen(false);
      } else {
        dismissedUntilLeave = false;
        setOpen(true, { pin: true });
      }
    });

    // Keep capsule and popover strictly within viewport on resize
    var resizeTick = false;
    function onResize() {
      if (resizeTick) return;
      resizeTick = true;
      requestAnimationFrame(function () {
        resizeTick = false;
        if (hasCustomPos) {
          if (savedRatio) applySavedRatio();
          else {
            var r = pill.getBoundingClientRect();
            applyPos(r.left, r.top);
          }
        }
        if (isOpen) updatePopoverPlacement();
      });
    }
    window.addEventListener('resize', onResize, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', onResize, { passive: true });
    }

    // Sync localized ARIA labels & QR image alt text when language toggles in place
    function syncLocaleLabels() {
      root.setAttribute('aria-label', t('24/7 Concierge contact', '24 小时客服联系'));
      closeBtn.setAttribute('aria-label', t('Close contact card', '关闭联系卡片'));
      qrImgs.forEach(function (img) {
        img.alt = t(img.getAttribute('data-alt-en'), img.getAttribute('data-alt-zh'));
      });
      root.querySelectorAll('.ly-fab__copy').forEach(function (btn) {
        btn.setAttribute('aria-label', t(btn.getAttribute('data-copy-en'), btn.getAttribute('data-copy-zh')));
      });
      if (hasCustomPos && savedRatio) applySavedRatio();
      if (isOpen) updatePopoverPlacement();
    }

    new MutationObserver(syncLocaleLabels).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang']
    });
  });
})();
