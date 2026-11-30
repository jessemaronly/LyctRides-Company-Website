/**
 * Lyctrides Reusable Booking Widget (assets/booking/widget.js)
 * Shared by index.html (hero booking bar) and booking.html (inline modify panel).
 *
 * Key rules (W2 §2 & Spec §4.1):
 * - All pickup/return times are interpreted and submitted in Beijing Time (+08:00).
 * - minLeadHours / suggestedLeadHours loaded from GET /api/public/client-rates.
 * - Accessible combobox (role="combobox" + listbox, 300ms debounce, >=2 chars, AbortController).
 * - origin.city and dest.city (when dest present) are REQUIRED (P1 contract):
 *   auto-filled from airport or suggestion; inline city picker required when hand-typed.
 * - Intercity (INTERCITY_TRIP) requires selecting from suggestions (lat/lng required).
 */
(function (global) {
  'use strict';

  var DRAFT_KEY = 'lyct-booking-draft';
  var BJ_OFFSET_MS = 8 * 3600 * 1000;
  var HOT_CITIES = ['广州', '深圳', '上海', '北京', '香港', '澳门', '杭州', '成都', '南京', '苏州', '重庆', '西安', '厦门', '三亚', '武汉', '天津', '珠海', '佛山', '东莞'];

  var airportsPromise = null;
  var citiesPromise = null;

  function loadAirports() {
    if (!airportsPromise) {
      airportsPromise = fetch('/data/airports.json')
        .then(function (r) { return r.json(); })
        .then(function (d) { return d.airports || []; })
        .catch(function () { return []; });
    }
    return airportsPromise;
  }

  function loadCities() {
    if (!citiesPromise) {
      citiesPromise = fetch('/data/cities.json')
        .then(function (r) { return r.json(); })
        .then(function (d) { return d.cities || []; })
        .catch(function () { return []; });
    }
    return citiesPromise;
  }

  function isZh() {
    return (document.documentElement.lang || 'en').toLowerCase().indexOf('zh') === 0;
  }

  function t(en, cn) {
    return isZh() ? cn : en;
  }

  function bjPartsFromEpoch(ms) {
    var d = new Date(ms + BJ_OFFSET_MS);
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return {
      date: d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()),
      time: pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()),
    };
  }

  function epochFromBj(dateStr, timeStr) {
    if (!dateStr || !timeStr) return NaN;
    return Date.parse(dateStr + 'T' + timeStr + ':00+08:00');
  }

  function isoBj(dateStr, timeStr) {
    if (!dateStr || !timeStr) return null;
    return dateStr + 'T' + timeStr + ':00+08:00';
  }

  function defaultBjDateTime(hoursAhead) {
    var ms = Date.now() + hoursAhead * 3600 * 1000;
    var step = 15 * 60 * 1000;
    ms = Math.ceil(ms / step) * step;
    return bjPartsFromEpoch(ms);
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mount(container, options) {
    options = options || {};
    var onPhoto = Boolean(options.onPhoto);
    var initial = options.initial || null;
    var rules = { minLeadHours: 2, suggestedLeadHours: 4 };

    var state = {
      tab: 'airport', // airport | city | charter
      airportDir: 'pickup', // pickup | dropoff
      charterType: 'HALF_DAY_CHARTER', // HALF_DAY_CHARTER | FULL_DAY_CHARTER | INTERCITY_TRIP
      direction: 'ONE_WAY', // ONE_WAY | ROUND_TRIP
      airportId: 'CAN',
      origin: { address: '', city: '广州', lat: null, lng: null, fromSuggestion: false },
      dest: { address: '', city: '广州', lat: null, lng: null, fromSuggestion: false },
      date: '',
      time: '',
      returnDate: '',
      returnTime: '',
    };

    var def = defaultBjDateTime(4);
    state.date = def.date;
    state.time = def.time;
    var defRet = defaultBjDateTime(28);
    state.returnDate = defRet.date;
    state.returnTime = defRet.time;

    if (initial) {
      var ot = initial.orderType || '';
      if (ot.indexOf('AIRPORT_PICKUP') === 0) {
        state.tab = 'airport';
        state.airportDir = 'pickup';
      } else if (ot.indexOf('AIRPORT_DROPOFF') === 0) {
        state.tab = 'airport';
        state.airportDir = 'dropoff';
      } else if (ot === 'CITY_TRIP') {
        state.tab = 'city';
      } else if (ot === 'HALF_DAY_CHARTER' || ot === 'FULL_DAY_CHARTER' || ot === 'INTERCITY_TRIP') {
        state.tab = 'charter';
        state.charterType = ot;
      }
      if (initial.airportId) state.airportId = initial.airportId;
      if (initial.direction) state.direction = initial.direction;
      if (initial.origin) state.origin = Object.assign({}, state.origin, initial.origin);
      if (initial.dest) state.dest = Object.assign({}, state.dest, initial.dest);
      if (initial.useTime) {
        var ms = Date.parse(initial.useTime);
        if (Number.isFinite(ms)) {
          var p = bjPartsFromEpoch(ms);
          state.date = p.date;
          state.time = p.time;
        }
      }
      if (initial.returnTime) {
        var rms = Date.parse(initial.returnTime);
        if (Number.isFinite(rms)) {
          var rp = bjPartsFromEpoch(rms);
          state.returnDate = rp.date;
          state.returnTime = rp.time;
        }
      }
    }

    var airports = [];
    var cities = [];
    var uid = 'bw-' + Math.random().toString(36).slice(2, 7);

    // Fetch rules, airports, cities in parallel
    Promise.all([
      global.LyctBookingApi ? global.LyctBookingApi.rules().catch(function () { return null; }) : Promise.resolve(null),
      loadAirports(),
      loadCities(),
    ]).then(function (res) {
      var r = res[0];
      if (r && r.rules && r.rules.booking) {
        if (typeof r.rules.booking.minLeadHours === 'number') rules.minLeadHours = r.rules.booking.minLeadHours;
        if (typeof r.rules.booking.suggestedLeadHours === 'number') rules.suggestedLeadHours = r.rules.booking.suggestedLeadHours;
      }
      airports = res[1];
      cities = res[2];
      if (!initial) {
        var d0 = defaultBjDateTime(Math.max(rules.suggestedLeadHours, rules.minLeadHours + 1));
        state.date = d0.date;
        state.time = d0.time;
      }
      render();
    });

    function buildCityOptions(selected) {
      var seen = {};
      var opts = [];
      HOT_CITIES.forEach(function (c) {
        seen[c] = true;
        opts.push('<option value="' + escHtml(c) + '"' + (selected === c ? ' selected' : '') + '>' + escHtml(c) + '</option>');
      });
      cities.forEach(function (c) {
        if (!seen[c.nameZh]) {
          seen[c.nameZh] = true;
          opts.push('<option value="' + escHtml(c.nameZh) + '"' + (selected === c.nameZh ? ' selected' : '') + '>' + escHtml(c.nameZh) + '</option>');
        }
      });
      return opts.join('');
    }

    function buildAirportOptions(selectedId) {
      return airports.map(function (a) {
        var label = isZh()
          ? a.city + ' · ' + a.nameZh + ' (' + a.id + ')'
          : a.nameEn + ' (' + a.id + ')';
        return '<option value="' + escHtml(a.id) + '"' + (selectedId === a.id ? ' selected' : '') + '>' + escHtml(label) + '</option>';
      }).join('');
    }

    function getOrderType() {
      if (state.tab === 'airport') {
        return state.airportDir === 'pickup' ? 'AIRPORT_PICKUP_DOMESTIC' : 'AIRPORT_DROPOFF_DOMESTIC';
      }
      if (state.tab === 'city') return 'CITY_TRIP';
      return state.charterType;
    }

    function renderAddressField(roleKey, labelEn, labelCn, placeholderEn, placeholderCn, obj, requiredCoords) {
      var inputId = uid + '-' + roleKey;
      var listId = uid + '-' + roleKey + '-list';
      var cityId = uid + '-' + roleKey + '-city';
      return (
        '<div class="ly-field bw-addr-field" data-addr-role="' + roleKey + '">' +
          '<label class="ly-field__label" for="' + inputId + '">' +
            escHtml(t(labelEn, labelCn)) + '<span class="ly-field__req">*</span>' +
          '</label>' +
          '<div class="bw-addr-row">' +
            '<select id="' + cityId + '" class="ly-field__select bw-city-select" data-city-role="' + roleKey + '" aria-label="' + escHtml(t('City', '城市')) + '">' +
              buildCityOptions(obj.city || '广州') +
            '</select>' +
            '<div class="bw-combo-wrap">' +
              '<input id="' + inputId + '" class="ly-field__input bw-addr-input" type="text" autocomplete="off" ' +
                'role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="' + listId + '" aria-required="true" ' +
                'data-addr-input="' + roleKey + '" ' +
                'value="' + escHtml(obj.address || '') + '" ' +
                'placeholder="' + escHtml(t(placeholderEn, placeholderCn)) + '" />' +
              '<ul id="' + listId + '" class="bw-listbox" role="listbox" hidden></ul>' +
            '</div>' +
          '</div>' +
          (requiredCoords ? '<span class="bw-hint">' + escHtml(t('Select from dropdown for intercity', '跨城请从下拉联想中选择')) + '</span>' : '') +
          '<span class="ly-field__error" data-err="' + roleKey + '" aria-live="polite"></span>' +
        '</div>'
      );
    }

    function render() {
      var segClass = onPhoto ? 'ly-segmented ly-segmented--on-photo bw-seg-photo' : 'ly-segmented';
      var minDate = bjPartsFromEpoch(Date.now() + rules.minLeadHours * 3600 * 1000).date;
      var showDest = state.tab === 'city' || (state.tab === 'charter' && state.charterType === 'INTERCITY_TRIP');
      var isIntercity = state.tab === 'charter' && state.charterType === 'INTERCITY_TRIP';

      var subBar = '';
      if (state.tab === 'airport') {
        subBar =
          '<div class="bw-subrow">' +
            '<div class="bw-pill-group" role="radiogroup" aria-label="' + escHtml(t('Transfer direction', '接机或送机')) + '">' +
              '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.airportDir === 'pickup') + '" data-airport-dir="pickup">' + escHtml(t('Airport Pickup', '接机')) + '</button>' +
              '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.airportDir === 'dropoff') + '" data-airport-dir="dropoff">' + escHtml(t('Airport Drop-off', '送机')) + '</button>' +
            '</div>' +
          '</div>';
      } else if (state.tab === 'charter') {
        subBar =
          '<div class="bw-subrow">' +
            '<div class="bw-pill-group" role="radiogroup" aria-label="' + escHtml(t('Charter type', '包车类型')) + '">' +
              '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.charterType === 'HALF_DAY_CHARTER') + '" data-charter-type="HALF_DAY_CHARTER">' + escHtml(t('Half-Day (4h)', '半日包车')) + '</button>' +
              '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.charterType === 'FULL_DAY_CHARTER') + '" data-charter-type="FULL_DAY_CHARTER">' + escHtml(t('Full-Day (8h)', '全日包车')) + '</button>' +
              '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.charterType === 'INTERCITY_TRIP') + '" data-charter-type="INTERCITY_TRIP">' + escHtml(t('Intercity', '跨城用车')) + '</button>' +
            '</div>' +
            (isIntercity
              ? '<div class="bw-pill-group" role="radiogroup" aria-label="' + escHtml(t('Trip direction', '单程或往返')) + '">' +
                  '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.direction === 'ONE_WAY') + '" data-trip-dir="ONE_WAY">' + escHtml(t('One-way', '单程')) + '</button>' +
                  '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.direction === 'ROUND_TRIP') + '" data-trip-dir="ROUND_TRIP">' + escHtml(t('Round-trip', '往返')) + '</button>' +
                '</div>'
              : '') +
          '</div>';
      }

      var fieldsHtml = '';
      if (state.tab === 'airport') {
        var airportSelect =
          '<div class="ly-field">' +
            '<label class="ly-field__label" for="' + uid + '-airport">' + escHtml(t('Airport', '机场')) + '<span class="ly-field__req">*</span></label>' +
            '<select id="' + uid + '-airport" class="ly-field__select" data-airport-select aria-required="true">' +
              buildAirportOptions(state.airportId) +
            '</select>' +
            '<span class="ly-field__error" data-err="airport" aria-live="polite"></span>' +
          '</div>';
        var otherField = state.airportDir === 'pickup'
          ? renderAddressField('dest', 'Drop-off Address', '下车地点', 'Hotel, office or address', '酒店、写字楼或地址', state.dest, false)
          : renderAddressField('origin', 'Pickup Address', '上车地点', 'Hotel, office or address', '酒店、写字楼或地址', state.origin, false);
        fieldsHtml = state.airportDir === 'pickup' ? (airportSelect + otherField) : (otherField + airportSelect);
      } else {
        fieldsHtml = renderAddressField('origin', 'Pickup Location', '上车地点', 'Hotel, station or address', '酒店、机场或详细地址', state.origin, isIntercity);
        if (showDest) {
          fieldsHtml += renderAddressField('dest', 'Drop-off Location', '下车地点', 'Destination address', '目的地详细地址', state.dest, isIntercity);
        }
      }

      var timeLabel = (state.tab === 'airport' && state.airportDir === 'pickup')
        ? t('Flight Arrival (GMT+8)', '落地时间（北京时间）')
        : t('Time (GMT+8)', '时间（北京时间）');

      var dateTimeHtml =
        '<div class="bw-dt-pair">' +
          '<div class="ly-field">' +
            '<label class="ly-field__label" for="' + uid + '-date">' + escHtml(t('Date', '日期')) + '<span class="ly-field__req">*</span></label>' +
            '<input id="' + uid + '-date" class="ly-field__input" type="date" min="' + minDate + '" value="' + escHtml(state.date) + '" data-date-input aria-required="true" />' +
          '</div>' +
          '<div class="ly-field">' +
            '<label class="ly-field__label" for="' + uid + '-time">' + escHtml(timeLabel) + '<span class="ly-field__req">*</span></label>' +
            '<input id="' + uid + '-time" class="ly-field__input" type="time" value="' + escHtml(state.time) + '" data-time-input aria-required="true" />' +
          '</div>' +
        '</div>';

      var returnHtml = '';
      if (isIntercity && state.direction === 'ROUND_TRIP') {
        returnHtml =
          '<div class="bw-dt-pair">' +
            '<div class="ly-field">' +
              '<label class="ly-field__label" for="' + uid + '-rdate">' + escHtml(t('Return Date', '返程日期')) + '<span class="ly-field__req">*</span></label>' +
              '<input id="' + uid + '-rdate" class="ly-field__input" type="date" min="' + escHtml(state.date || minDate) + '" value="' + escHtml(state.returnDate) + '" data-rdate-input aria-required="true" />' +
            '</div>' +
            '<div class="ly-field">' +
              '<label class="ly-field__label" for="' + uid + '-rtime">' + escHtml(t('Return Time (GMT+8)', '返程时间（北京时间）')) + '<span class="ly-field__req">*</span></label>' +
              '<input id="' + uid + '-rtime" class="ly-field__input" type="time" value="' + escHtml(state.returnTime) + '" data-rtime-input aria-required="true" />' +
            '</div>' +
          '</div>';
      }

      container.innerHTML =
        '<div class="bw-root">' +
          '<div class="bw-seg-wrap">' +
            '<div class="' + segClass + '" role="radiogroup" aria-label="' + escHtml(t('Booking type', '预订类型')) + '">' +
              '<button type="button" class="ly-segmented__item" role="radio" aria-checked="' + (state.tab === 'airport') + '" data-tab="airport">' + escHtml(t('Airport', '接送机')) + '</button>' +
              '<button type="button" class="ly-segmented__item" role="radio" aria-checked="' + (state.tab === 'city') + '" data-tab="city">' + escHtml(t('City', '市内用车')) + '</button>' +
              '<button type="button" class="ly-segmented__item" role="radio" aria-checked="' + (state.tab === 'charter') + '" data-tab="charter">' + escHtml(t('Charter', '包车·跨城')) + '</button>' +
            '</div>' +
          '</div>' +
          '<form class="bw-card" novalidate>' +
            subBar +
            '<div class="bw-grid">' +
              fieldsHtml +
              dateTimeHtml +
              returnHtml +
              '<div class="bw-submit-col">' +
                '<button type="submit" class="ly-btn ly-btn--primary bw-submit-btn">' +
                  escHtml(options.submitLabel || t('View options', '选择车型')) +
                '</button>' +
              '</div>' +
            '</div>' +
            '<div class="bw-feedback" data-bw-feedback aria-live="polite"></div>' +
          '</form>' +
        '</div>';

      bindEvents();
      checkSoftLeadHint();
    }

    function checkSoftLeadHint() {
      var fb = container.querySelector('[data-bw-feedback]');
      if (!fb) return;
      var ms = epochFromBj(state.date, state.time);
      if (!Number.isFinite(ms)) return;
      var minMs = Date.now() + rules.minLeadHours * 3600 * 1000;
      var sugMs = Date.now() + rules.suggestedLeadHours * 3600 * 1000;
      if (ms >= minMs && ms < sugMs) {
        fb.className = 'bw-feedback bw-feedback--hint';
        fb.textContent = t(
          'We recommend booking at least ' + rules.suggestedLeadHours + ' hours in advance.',
          '建议至少提前 ' + rules.suggestedLeadHours + ' 小时预约。'
        );
      } else if (fb.classList.contains('bw-feedback--hint')) {
        fb.textContent = '';
      }
    }

    function bindEvents() {
      // Segmented control + arrow key navigation (§7.3)
      var tabBtns = Array.prototype.slice.call(container.querySelectorAll('[data-tab]'));
      tabBtns.forEach(function (btn, idx) {
        btn.addEventListener('click', function () {
          state.tab = btn.getAttribute('data-tab');
          render();
        });
        btn.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            var next = tabBtns[(idx + 1) % tabBtns.length];
            state.tab = next.getAttribute('data-tab');
            render();
            var el = container.querySelector('[data-tab="' + state.tab + '"]');
            if (el) el.focus();
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            var prev = tabBtns[(idx - 1 + tabBtns.length) % tabBtns.length];
            state.tab = prev.getAttribute('data-tab');
            render();
            var el2 = container.querySelector('[data-tab="' + state.tab + '"]');
            if (el2) el2.focus();
          }
        });
      });

      container.querySelectorAll('[data-airport-dir]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.airportDir = btn.getAttribute('data-airport-dir');
          render();
        });
      });
      container.querySelectorAll('[data-charter-type]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.charterType = btn.getAttribute('data-charter-type');
          if (state.charterType !== 'INTERCITY_TRIP') state.direction = 'ONE_WAY';
          render();
        });
      });
      container.querySelectorAll('[data-trip-dir]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.direction = btn.getAttribute('data-trip-dir');
          render();
        });
      });

      var apSel = container.querySelector('[data-airport-select]');
      if (apSel) {
        apSel.addEventListener('change', function () {
          state.airportId = apSel.value;
          var ap = airports.find(function (a) { return a.id === state.airportId; });
          if (ap) {
            if (state.airportDir === 'pickup') state.dest.city = ap.city;
            else state.origin.city = ap.city;
            render();
          }
        });
      }

      container.querySelectorAll('[data-city-role]').forEach(function (sel) {
        sel.addEventListener('change', function () {
          var role = sel.getAttribute('data-city-role');
          state[role].city = sel.value;
        });
      });

      var dateEl = container.querySelector('[data-date-input]');
      var timeEl = container.querySelector('[data-time-input]');
      if (dateEl) dateEl.addEventListener('change', function () { state.date = dateEl.value; checkSoftLeadHint(); });
      if (timeEl) timeEl.addEventListener('change', function () { state.time = timeEl.value; checkSoftLeadHint(); });
      var rdateEl = container.querySelector('[data-rdate-input]');
      var rtimeEl = container.querySelector('[data-rtime-input]');
      if (rdateEl) rdateEl.addEventListener('change', function () { state.returnDate = rdateEl.value; });
      if (rtimeEl) rtimeEl.addEventListener('change', function () { state.returnTime = rtimeEl.value; });

      // Accessible address comboboxes
      container.querySelectorAll('[data-addr-input]').forEach(function (input) {
        var role = input.getAttribute('data-addr-input');
        var list = document.getElementById(input.getAttribute('aria-controls'));
        var timer = null;
        var controller = null;
        var items = [];
        var activeIdx = -1;

        function closeList() {
          if (!list) return;
          list.hidden = true;
          list.innerHTML = '';
          input.setAttribute('aria-expanded', 'false');
          input.removeAttribute('aria-activedescendant');
          items = [];
          activeIdx = -1;
        }

        function pickItem(item) {
          if (!item) return;
          state[role] = {
            address: item.address || item.name || '',
            city: item.city || state[role].city || '广州',
            lat: typeof item.lat === 'number' ? item.lat : null,
            lng: typeof item.lng === 'number' ? item.lng : null,
            fromSuggestion: true,
          };
          input.value = state[role].address;
          var citySel = container.querySelector('[data-city-role="' + role + '"]');
          if (citySel && state[role].city) citySel.value = state[role].city;
          closeList();
          var errEl = container.querySelector('[data-err="' + role + '"]');
          if (errEl) errEl.textContent = '';
        }

        function renderList() {
          if (!list) return;
          if (!items.length) { closeList(); return; }
          list.innerHTML = items.map(function (it, i) {
            var optId = input.id + '-opt-' + i;
            return (
              '<li id="' + optId + '" role="option" class="bw-option' + (i === activeIdx ? ' is-active' : '') + '" aria-selected="' + (i === activeIdx) + '" data-opt-idx="' + i + '">' +
                '<span class="bw-option__name">' + escHtml(it.name || it.address) + '</span>' +
                '<span class="bw-option__addr">' + escHtml((it.city ? it.city + ' · ' : '') + (it.address || '')) + '</span>' +
              '</li>'
            );
          }).join('');
          list.hidden = false;
          input.setAttribute('aria-expanded', 'true');
          if (activeIdx >= 0) input.setAttribute('aria-activedescendant', input.id + '-opt-' + activeIdx);
          list.querySelectorAll('[data-opt-idx]').forEach(function (li) {
            li.addEventListener('mousedown', function (e) {
              e.preventDefault();
              pickItem(items[Number(li.getAttribute('data-opt-idx'))]);
            });
          });
        }

        input.addEventListener('input', function () {
          var q = input.value.trim();
          state[role].address = q;
          state[role].lat = null;
          state[role].lng = null;
          state[role].fromSuggestion = false;
          if (timer) clearTimeout(timer);
          if (controller) controller.abort();
          if (q.length < 2) { closeList(); return; }
          timer = setTimeout(function () {
            controller = new AbortController();
            if (!global.LyctBookingApi) return;
            global.LyctBookingApi.suggest(q, state[role].city, controller.signal)
              .then(function (data) {
                items = (data && Array.isArray(data.places)) ? data.places.slice(0, 6) : [];
                activeIdx = -1;
                renderList();
              })
              .catch(function () {});
          }, 300);
        });

        input.addEventListener('keydown', function (e) {
          if (!items.length || list.hidden) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            activeIdx = (activeIdx + 1) % items.length;
            renderList();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            activeIdx = (activeIdx - 1 + items.length) % items.length;
            renderList();
          } else if (e.key === 'Enter' && activeIdx >= 0) {
            e.preventDefault();
            pickItem(items[activeIdx]);
          } else if (e.key === 'Escape') {
            closeList();
          }
        });

        input.addEventListener('blur', function () {
          setTimeout(closeList, 160);
        });
      });

      // Form submit
      var form = container.querySelector('form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          handleSubmit();
        });
      }
    }

    function setFieldError(role, msg) {
      var el = container.querySelector('[data-err="' + role + '"]');
      if (el) el.textContent = msg;
    }

    function handleSubmit() {
      container.querySelectorAll('.ly-field__error').forEach(function (el) { el.textContent = ''; });
      var fb = container.querySelector('[data-bw-feedback]');
      if (fb) { fb.textContent = ''; fb.className = 'bw-feedback'; }

      var orderType = getOrderType();
      var isIntercity = orderType === 'INTERCITY_TRIP';
      var originObj, destObj = null;

      if (state.tab === 'airport') {
        var ap = airports.find(function (a) { return a.id === state.airportId; }) || airports[0];
        if (!ap) {
          setFieldError('airport', t('Please select an airport.', '请选择机场。'));
          return;
        }
        var apPoint = {
          address: isZh() ? ap.nameZh : ap.nameEn,
          city: ap.city,
          lat: typeof ap.lat === 'number' ? ap.lat : null,
          lng: typeof ap.lng === 'number' ? ap.lng : null,
        };
        if (state.airportDir === 'pickup') {
          originObj = apPoint;
          destObj = {
            address: (state.dest.address || '').trim(),
            city: state.dest.city || ap.city,
            lat: state.dest.lat,
            lng: state.dest.lng,
          };
          if (!destObj.address) {
            setFieldError('dest', t('Please enter your drop-off address.', '请填写下车地点。'));
            return;
          }
        } else {
          originObj = {
            address: (state.origin.address || '').trim(),
            city: state.origin.city || ap.city,
            lat: state.origin.lat,
            lng: state.origin.lng,
          };
          destObj = apPoint;
          if (!originObj.address) {
            setFieldError('origin', t('Please enter your pickup address.', '请填写上车地点。'));
            return;
          }
        }
      } else {
        originObj = {
          address: (state.origin.address || '').trim(),
          city: state.origin.city || '',
          lat: state.origin.lat,
          lng: state.origin.lng,
        };
        if (!originObj.address) {
          setFieldError('origin', t('Please enter a pickup location.', '请填写上车地点。'));
          return;
        }
        if (!originObj.city) {
          setFieldError('origin', t('Please select a city.', '请选择城市。'));
          return;
        }
        if (isIntercity && (originObj.lat == null || originObj.lng == null)) {
          setFieldError('origin', t('Intercity rides require choosing an address from the dropdown.', '跨城用车请从地址联想结果中选择起点。'));
          return;
        }
        if (state.tab === 'city' || isIntercity) {
          destObj = {
            address: (state.dest.address || '').trim(),
            city: state.dest.city || '',
            lat: state.dest.lat,
            lng: state.dest.lng,
          };
          if (!destObj.address) {
            setFieldError('dest', t('Please enter a drop-off location.', '请填写下车地点。'));
            return;
          }
          if (!destObj.city) {
            setFieldError('dest', t('Please select a destination city.', '请选择目的地城市。'));
            return;
          }
          if (isIntercity && (destObj.lat == null || destObj.lng == null)) {
            setFieldError('dest', t('Intercity rides require choosing a destination from the dropdown.', '跨城用车请从地址联想结果中选择目的地。'));
            return;
          }
        }
      }

      // Validate Beijing lead time
      var useMs = epochFromBj(state.date, state.time);
      var minMs = Date.now() + rules.minLeadHours * 3600 * 1000;
      if (!Number.isFinite(useMs) || useMs < minMs) {
        if (fb) {
          fb.className = 'bw-feedback bw-feedback--error';
          fb.textContent = t(
            'Pickup time must be at least ' + rules.minLeadHours + ' hours from now (Beijing Time).',
            '用车时间至少需提前 ' + rules.minLeadHours + ' 小时（北京时间）。'
          );
        }
        return;
      }

      var returnIso = null;
      if (isIntercity && state.direction === 'ROUND_TRIP') {
        var retMs = epochFromBj(state.returnDate, state.returnTime);
        if (!Number.isFinite(retMs) || retMs <= useMs) {
          if (fb) {
            fb.className = 'bw-feedback bw-feedback--error';
            fb.textContent = t('Return time must be after pickup time.', '返程时间需晚于去程用车时间。');
          }
          return;
        }
        returnIso = isoBj(state.returnDate, state.returnTime);
      }

      var draft = {
        orderType: orderType,
        airportId: state.tab === 'airport' ? state.airportId : null,
        useTime: isoBj(state.date, state.time),
        origin: originObj,
        dest: destObj,
        direction: isIntercity ? state.direction : 'ONE_WAY',
        returnTime: returnIso,
      };

      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        // Codex P1-1: generate a fresh idempotency key for every new draft from homepage
        if (typeof options.onSubmit !== 'function') {
          var newReqId = (global.crypto && typeof global.crypto.randomUUID === 'function')
            ? global.crypto.randomUUID().toLowerCase()
            : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
                var r = (Math.random() * 16) | 0;
                return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
              });
          sessionStorage.setItem('lyct-booking-req-id', newReqId);
          sessionStorage.removeItem('lyct-booking-confirmed');
        }
      } catch (_) {}

      if (typeof options.onSubmit === 'function') {
        options.onSubmit(draft);
        return;
      }

      var qs = new URLSearchParams();
      qs.set('t', draft.orderType);
      qs.set('at', draft.useTime);
      qs.set('o', draft.origin.address);
      qs.set('oc', draft.origin.city);
      if (draft.dest) {
        qs.set('d', draft.dest.address);
        qs.set('dc', draft.dest.city);
      }
      if (draft.direction && draft.direction !== 'ONE_WAY') qs.set('dir', draft.direction);
      if (draft.returnTime) qs.set('rt', draft.returnTime);
      var mock = global.LyctBookingApi && global.LyctBookingApi.getMockMode();
      if (mock) qs.set('mock', mock);
      global.location.href = '/booking.html?' + qs.toString();
    }

    // Re-render labels cleanly when html[lang] changes
    var mo = new MutationObserver(function () { render(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

    render();
    return { rerender: render, destroy: function () { mo.disconnect(); } };
  }

  global.LyctBookingWidget = {
    mount: mount,
    DRAFT_KEY: DRAFT_KEY,
  };
})(window);
