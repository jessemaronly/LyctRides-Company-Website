/* Country calling codes and national phone examples. Examples use libphonenumber metadata. */
(function () {
  'use strict';
  var common = ['CN','HK','MO','TW','US','CA','GB','SG','JP','KR'];
  var preferred = { '+1':'US', '+7':'RU', '+44':'GB', '+39':'IT', '+61':'AU',
    '+590':'GP', '+599':'CW', '+262':'RE', '+358':'FI', '+47':'NO', '+212':'MA' };
  var promise, countries, opened;
  var defaults = [
    { iso: 'CN', dial: '+86', example: '138 0013 8000' },
    { iso: 'US', dial: '+1', example: '(201) 555-0123' },
    { iso: 'GB', dial: '+44', example: '07700 900123' },
  ];

  function browserRegion() {
    try { return new Intl.Locale(navigator.language).region; }
    catch (_) { return ''; }
  }

  function getDefault(zh) {
    var region = browserRegion() || (zh ? 'CN' : 'US');
    return regionInfo(region) || defaults[zh ? 0 : 1];
  }

  function regionInfo(iso) {
    return defaults.find(function (row) { return row.iso === iso; }) ||
      (countries && countries.find(function (row) { return row.iso === iso; }));
  }

  function placeholder(iso, zh) {
    var row = regionInfo(iso);
    return (row && row.example) || (zh ? '电话号码' : 'Phone number');
  }
  // Calling plans whose national trunk prefix is 0 (libphonenumber 1.12.41 metadata).
  // Parentheses distinguish a trunk marker from a significant subscriber digit.
  var zeroTrunk = new Set((
    '20 27 31 32 33 40 41 43 44 46 49 51 53 54 55 57 58 60 61 62 63 64 66 81 82 84 86 90 91 92 93 94 95 98 ' +
    '211 212 213 218 231 232 233 234 243 249 250 251 252 254 255 256 260 261 262 263 264 265 291 ' +
    '353 355 358 359 370 373 374 377 380 381 382 383 385 386 387 389 421 423 508 590 591 593 594 595 596 598 ' +
    '686 850 855 856 880 886 961 962 963 964 966 967 970 971 972 976 977 994 995 996'
  ).split(' '));

  function compactNumber(raw, dial, exact) {
    var text = String(raw || '').normalize('NFKC').replace(/[\s.\-\u2010-\u2015]/g, '');
    var international = text.startsWith('+') || (!exact && text.startsWith('00'));
    if (international) {
      text = text.replace(/^((?:\+|00)(\d{1,3}))\(0\)/, function (marked, prefix, code) {
        return zeroTrunk.has(code) ? prefix : marked;
      });
    } else if (dial && zeroTrunk.has(dial.slice(1))) {
      text = text.replace(/^\(0\)/, '');
    }
    text = text.replace(/[()]/g, '');
    // UK national numbers always omit their domestic trunk zero after +44.
    if (international) return text.replace(/^((?:\+|00)44)0(?=[1-9])/, '$1');
    if (dial === '+44') return text.replace(/^0(?=[1-9])/, '');
    return text;
  }

  function toE164(dial, raw, exact) {
    var digits = compactNumber(raw, dial, exact);
    // An explicit international prefix has already been separated by the picker.
    if (exact && /^\d+$/.test(digits)) return dial + digits;
    if (digits.indexOf('00') === 0) return '+' + digits.slice(2);
    if (digits.charAt(0) === '+') return digits;
    if (!/^\+[1-9]\d*$/.test(dial)) return '';
    if (dial === '+86') return dial + digits.replace(/^0(?=10|[2-9])/, '');
    if (dial === '+7' && /^8\d{10}$/.test(digits)) return dial + digits.slice(1);
    if (dial === '+375' && /^80\d{9}$/.test(digits)) return dial + digits.slice(2);
    if (dial === '+36' && /^06\d{8,9}$/.test(digits)) return dial + digits.slice(2);
    if (dial === '+993' && /^8\d{8}$/.test(digits)) return dial + digits.slice(1);
    // These numbering plans include an initial zero in the international subscriber number.
    if (['+39','+225','+229','+241','+242','+378'].includes(dial)) return dial + digits;
    return dial + digits.replace(/^0/, '');
  }

  function load() {
    if (!promise) promise = fetch('/data/dial-codes.json?v=20261204examples').then(function (response) {
      if (!response.ok) throw new Error('Country codes unavailable');
      return response.json();
    }).then(function (data) { countries = data; return data; }).catch(function (error) {
      promise = null;
      throw error;
    });
    return promise;
  }

  function attach(host, change) {
    var toggle = host.querySelector('[data-dial-toggle]');
    var input = host.querySelector('input[type=tel]');
    var panel = host.querySelector('[data-dial-panel]');
    var search = panel.querySelector('[role=combobox]');
    var list = panel.querySelector('[role=listbox]');
    var status = panel.querySelector('[role=status]');
    var zh = document.documentElement.lang.startsWith('zh');
    var sorted, activeIndex = -1;

    function updateChoice(iso, dial, exact) {
      host.dataset.iso = iso;
      host.dataset.dial = dial;
      host.dataset.exact = exact ? '1' : '0';
      toggle.querySelector('.bk-dial-iso').textContent = iso;
      toggle.querySelector('.bk-dial-number').textContent = dial;
      toggle.setAttribute('aria-label', (zh ? '国际区号，' : 'Country code, ') + iso + ' ' + dial);
      input.placeholder = placeholder(iso, zh);
      change(iso, dial, input.value, exact);
    }

    function international() {
      var value = input.value.normalize('NFKC').trim();
      if (host.dataset.exact === '1') {
        if (!value) updateChoice(host.dataset.iso, host.dataset.dial, false);
        if (value.startsWith('00')) return;
      }
      if (!/^(?:\+|00)\s*\d/.test(value)) return;
      function apply(rows) {
        if (!host.isConnected || input.value.normalize('NFKC').trim() !== value) return;
        var digits = compactNumber(value).replace(/^00/, '+');
        if (!/^\+\d+$/.test(digits)) return;
        // Wait for enough keystrokes to distinguish overlapping calling prefixes.
        if (rows.some(function (row) { return row.dial.length > digits.length && row.dial.startsWith(digits); })) return;
        var matches = rows.filter(function (row) { return digits.startsWith(row.dial); });
        if (!matches.length) return;
        var dial = matches.reduce(function (longest, row) {
          return row.dial.length > longest.length ? row.dial : longest;
        }, '');
        var group = matches.filter(function (row) { return row.dial === dial; });
        var selected = group.find(function (row) { return row.iso === host.dataset.iso; }) ||
          group.find(function (row) { return row.iso === preferred[dial]; }) || group[0];
        input.value = digits.slice(dial.length);
        updateChoice(selected.iso, dial, true);
      }
      if (countries) apply(countries);
      else load().then(apply).catch(function () { /* A full international number also submits directly. */ });
    }

    function close(restore) {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      if (opened && opened.host === host) opened = null;
      if (restore) toggle.focus();
    }

    function highlight(index) {
      var options = list.querySelectorAll('[role=option]');
      if (!options.length) return;
      if (options[activeIndex]) options[activeIndex].classList.remove('is-active');
      activeIndex = (index + options.length) % options.length;
      var current = options[activeIndex];
      current.classList.add('is-active');
      search.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block:'nearest' });
    }

    function renderOptions() {
      list.replaceChildren();
      search.removeAttribute('aria-activedescendant');
      activeIndex = -1;
      if (!sorted) return;
      var q = search.value.normalize('NFKC').trim().toLowerCase();
      var nextId = 0;
      function group(label, rows) {
        if (!rows.length) return;
        var container = document.createElement('div');
        container.setAttribute('role', 'group');
        container.setAttribute('aria-label', label);
        if (!q) {
          var heading = document.createElement('div');
          heading.className = 'bk-dial-group';
          heading.setAttribute('aria-hidden', 'true');
          heading.textContent = label;
          container.appendChild(heading);
        }
        rows.forEach(function (row) {
          var option = document.createElement('div');
          option.id = list.id + '-' + nextId++;
          option.setAttribute('role','option');
          option.dataset.iso = row.iso;
          option.dataset.dial = row.dial;
          option.setAttribute('aria-selected', String(row.iso === host.dataset.iso));
          var name = document.createElement('span');
          name.textContent = zh ? row.zh : row.en;
          var code = document.createElement('span');
          code.className = 'bk-dial-number';
          code.textContent = row.dial;
          option.append(name, code);
          container.appendChild(option);
        });
        list.appendChild(container);
      }
      if (!q) group(zh ? '常用' : 'Frequently used', common.map(function (iso) {
        return sorted.find(function (row) { return row.iso === iso; });
      }));
      function rank(row) {
        var en = row.en.toLowerCase();
        if (row.iso.toLowerCase() === q || row.dial === q || row.dial.slice(1) === q) return 0;
        if (en.startsWith(q) || row.zh.startsWith(q)) return 1;
        return 2;
      }
      var matches = q ? sorted.filter(function (r) {
        return (r.en + ' ' + r.zh + ' ' + r.iso + ' ' + r.dial).toLowerCase().includes(q);
      }).sort(function (a,b) { return rank(a) - rank(b); }) : sorted;
      group(zh ? '全部' : 'All countries and regions', matches);
      list.scrollTop = 0;
      status.textContent = !matches.length ? (zh ? '未找到匹配地区' : 'No matching countries or regions') : '';
    }

    function position() {
      var bounds = host.getBoundingClientRect();
      var viewport = window.visualViewport;
      var top = viewport ? viewport.offsetTop : 0;
      var bottom = top + (viewport ? viewport.height : innerHeight);
      var below = bottom - bounds.bottom - 12;
      var above = bounds.top - top - 78;
      var up = below < 260 && above > below;
      panel.classList.toggle('is-above', up);
      panel.style.setProperty('--dial-room', Math.max(120, up ? above : below) + 'px');
    }

    function open(previous) {
      if (opened) opened.close(false);
      opened = {host:host, close:close, position:position, state:function () {
        return { query:search.value, active:activeIndex, scroll:list.scrollTop };
      }};
      search.value = previous ? previous.query : '';
      list.replaceChildren();
      status.textContent = zh ? '正在加载…' : 'Loading…';
      panel.hidden = false;
      toggle.setAttribute('aria-expanded','true');
      position();
      search.focus({ preventScroll:true });
      load().then(function (rows) {
        if (!host.isConnected || panel.hidden) return;
        if (!sorted) {
          var collator = new Intl.Collator(zh ? 'zh-Hans-CN' : 'en');
          sorted = rows.slice().sort(function (a,b) { return collator.compare(zh ? a.zh : a.en, zh ? b.zh : b.en); });
        }
        renderOptions();
        if (previous) {
          list.scrollTop = previous.scroll;
          if (previous.active >= 0) highlight(previous.active);
        }
      }).catch(function () {
        status.textContent = zh ? '暂时无法加载区号，请重新打开重试，或直接输入国际号码。' :
          'Reopen to retry, or enter a full international number.';
      });
    }

    function choose(option) {
      updateChoice(option.dataset.iso, option.dataset.dial);
      close(false);
      input.focus();
    }
    toggle.addEventListener('click', function () { if (panel.hidden) open(); else close(true); });
    toggle.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') { event.preventDefault(); open(); }
    });
    search.addEventListener('input', renderOptions);
    search.addEventListener('keydown', function (event) {
      var options = list.querySelectorAll('[role=option]');
      if (event.key === 'Escape') { event.preventDefault(); close(true); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        highlight(event.key === 'ArrowDown' ? activeIndex + 1 : (activeIndex < 0 ? options.length - 1 : activeIndex - 1));
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        var option = options[activeIndex < 0 ? 0 : activeIndex];
        if (option) choose(option);
      }
    });
    list.addEventListener('mousedown', function (event) { event.preventDefault(); });
    list.addEventListener('click', function (event) {
      var option = event.target.closest('[role=option]');
      if (option) choose(option);
    });
    host.addEventListener('focusout', function (event) {
      if (panel.hidden || host.contains(event.relatedTarget)) return;
      if (event.relatedTarget) close(false);
      else queueMicrotask(function () {
        if (host.isConnected && !host.contains(document.activeElement)) close(false);
      });
    });
    input.addEventListener('focus', function () { if (!panel.hidden) close(false); });
    input.addEventListener('beforeinput', function () {
      // Replacing the entire subscriber number starts a fresh local or international entry.
      if (host.dataset.exact === '1' && input.value && input.selectionStart === 0 && input.selectionEnd === input.value.length) {
        updateChoice(host.dataset.iso, host.dataset.dial, false);
      }
    });
    input.addEventListener('input', international);
    international();
    // A quote response can rebuild the form while the guest is searching.
    if (opened && !opened.host.isConnected && opened.host.dataset.dialPicker === host.dataset.dialPicker && !toggle.disabled) {
      open(opened.state());
    }
  }
  document.addEventListener('pointerdown', function (event) {
    if (opened && !opened.host.contains(event.target)) opened.close(false);
  });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () {
    if (opened && opened.host.isConnected) opened.position();
  });
  window.LyctPhonePicker = {
    attach: attach, toE164: toE164, getDefault: getDefault, placeholder: placeholder,
    loadDefault: function (zh) {
      var region = browserRegion();
      if (!region || regionInfo(region)) return Promise.resolve(getDefault(zh));
      return load().then(function () { return getDefault(zh); });
    }
  };
})();
