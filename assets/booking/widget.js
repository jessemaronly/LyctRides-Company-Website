/**
 * Lyctrides Reusable Booking Widget (assets/booking/widget.js)
 * iOS Liquid Glass + Breathing Jelly Pill + Custom Glass Calendar & Time Picker
 *
 * Preserves all P1 & Codex-verified contracts:
 * - Beijing Time (+08:00) for all pickup/return times
 * - minLeadHours / suggestedLeadHours from GET /api/public/client-rates
 * - origin.city & dest.city required (auto-filled or inline mini city select)
 * - Intercity requires suggestion selection (lat/lng)
 * - Homepage draft submit generates fresh lyct-booking-req-id & clears stale confirmed state
 */
(function (global) {
  'use strict';

  var DRAFT_KEY = 'lyct-booking-draft';
  var BJ_OFFSET_MS = 8 * 3600 * 1000;
  var HOT_CITIES = ['广州', '深圳', '上海', '北京', '香港', '澳门', '杭州', '成都', '南京', '苏州', '重庆', '西安', '厦门', '三亚', '武汉', '天津', '珠海', '佛山', '东莞'];
  var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DOW_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  var DOW_CN = ['日', '一', '二', '三', '四', '五', '六'];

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
  function t(en, cn) { return isZh() ? cn : en; }

  function bjPartsFromEpoch(ms) {
    var d = new Date(ms + BJ_OFFSET_MS);
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      day: d.getUTCDate(),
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

  function formatDisplayDate(dateStr) {
    if (!dateStr) return t('Select a date', '选择日期');
    var p = dateStr.split('-').map(Number);
    if (p.length !== 3) return dateStr;
    if (isZh()) return p[1] + '月' + p[2] + '日';
    return MONTHS_EN[p[1] - 1].slice(0, 3) + ' ' + p[2] + ', ' + p[0];
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var CHEVRON_SVG = '<svg class="bw-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
  var PIN_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:2px;opacity:.75;" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

  function mount(container, options) {
    options = options || {};
    var onPhoto = Boolean(options.onPhoto);
    var initial = options.initial || null;
    var rules = { minLeadHours: 2, suggestedLeadHours: 4 };

    var def = defaultBjDateTime(4);
    var defRet = defaultBjDateTime(28);

    var state = {
      tab: 'airport',
      airportDir: 'pickup',
      charterType: 'HALF_DAY_CHARTER',
      direction: 'ONE_WAY',
      airportId: 'CAN',
      origin: { address: '', city: '广州', lat: null, lng: null, fromSuggestion: false },
      dest: { address: '', city: '广州', lat: null, lng: null, fromSuggestion: false },
      date: def.date,
      time: def.time,
      returnDate: defRet.date,
      returnTime: defRet.time,
      openPanel: null, // null | 'date' | 'time' | 'rdate' | 'rtime' | 'suggest:origin' | 'suggest:dest'
      calYear: def.year,
      calMonth: def.month,
      suggestItems: [],
      suggestActiveIdx: -1,
      feedback: '',
      feedbackType: '',
      bounceJelly: false,
    };

    if (initial) {
      var ot = initial.orderType || '';
      if (ot.indexOf('AIRPORT_PICKUP') === 0) { state.tab = 'airport'; state.airportDir = 'pickup'; }
      else if (ot.indexOf('AIRPORT_DROPOFF') === 0) { state.tab = 'airport'; state.airportDir = 'dropoff'; }
      else if (ot === 'CITY_TRIP') { state.tab = 'city'; }
      else if (ot === 'HALF_DAY_CHARTER' || ot === 'FULL_DAY_CHARTER' || ot === 'INTERCITY_TRIP') {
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
          state.calYear = p.year;
          state.calMonth = p.month;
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
    var suggestTimer = null;
    var suggestController = null;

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
        state.calYear = d0.year;
        state.calMonth = d0.month;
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
          ? a.nameZh + ' (' + a.id + ')'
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

    function renderAddressCol(roleKey, labelEn, labelCn, placeholderEn, placeholderCn, obj) {
      var inputId = uid + '-' + roleKey;
      var listId = uid + '-' + roleKey + '-list';
      var isOpen = state.openPanel === 'suggest:' + roleKey;
      return (
        '<div class="bw-col">' +
          '<label class="bw-label" for="' + inputId + '">' + escHtml(t(labelEn, labelCn)) + '</label>' +
          '<div class="bw-underline-ctrl' + (isOpen ? ' is-open' : '') + '">' +
            '<select class="bw-city-mini" data-city-role="' + roleKey + '" aria-label="' + escHtml(t('City', '城市')) + '">' +
              buildCityOptions(obj.city || '广州') +
            '</select>' +
            '<input id="' + inputId + '" class="bw-input" type="text" autocomplete="off" ' +
              'role="combobox" aria-expanded="' + isOpen + '" aria-autocomplete="list" aria-controls="' + listId + '" aria-required="true" ' +
              'data-addr-input="' + roleKey + '" ' +
              'value="' + escHtml(obj.address || '') + '" ' +
              'placeholder="' + escHtml(t(placeholderEn, placeholderCn)) + '" />' +
          '</div>' +
        '</div>'
      );
    }

    function renderCalendarDrawer(targetKey) {
      var selectedDate = targetKey === 'rdate' ? state.returnDate : state.date;
      var minDateStr = targetKey === 'rdate'
        ? (state.date || bjPartsFromEpoch(Date.now() + rules.minLeadHours * 3600 * 1000).date)
        : bjPartsFromEpoch(Date.now() + rules.minLeadHours * 3600 * 1000).date;

      var y = state.calYear;
      var m = state.calMonth;
      var firstDow = new Date(Date.UTC(y, m, 1)).getUTCDay();
      var daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var dows = isZh() ? DOW_CN : DOW_EN;
      var monthLabel = isZh() ? (y + '年 ' + (m + 1) + '月') : (MONTHS_EN[m] + ' ' + y);

      var cells = dows.map(function (d) { return '<div class="bw-cal__dow">' + d + '</div>'; });
      for (var i = 0; i < firstDow; i++) cells.push('<div></div>');
      for (var day = 1; day <= daysInMonth; day++) {
        var ds = y + '-' + pad(m + 1) + '-' + pad(day);
        var disabled = ds < minDateStr;
        var sel = ds === selectedDate;
        cells.push(
          '<button type="button" class="bw-cal__day' + (sel ? ' is-selected' : '') + '" ' +
            'data-pick-date="' + ds + '" data-date-target="' + targetKey + '"' +
            (disabled ? ' disabled' : '') + '>' + day + '</button>'
        );
      }

      return (
        '<div class="bw-drawer" role="dialog" aria-label="' + escHtml(t('Select date', '选择日期')) + '">' +
          '<div class="bw-cal">' +
            '<div class="bw-cal__head">' +
              '<button type="button" class="bw-cal__nav" data-cal-prev aria-label="' + escHtml(t('Previous month', '上个月')) + '">‹</button>' +
              '<span class="bw-cal__month">' + escHtml(monthLabel) + '</span>' +
              '<button type="button" class="bw-cal__nav" data-cal-next aria-label="' + escHtml(t('Next month', '下个月')) + '">›</button>' +
            '</div>' +
            '<div class="bw-cal__grid">' + cells.join('') + '</div>' +
          '</div>' +
        '</div>'
      );
    }

    function renderTimeDrawer(targetKey) {
      var dateStr = targetKey === 'rtime' ? state.returnDate : state.date;
      var selectedTime = targetKey === 'rtime' ? state.returnTime : state.time;
      var minMs = targetKey === 'rtime'
        ? (epochFromBj(state.date, state.time) + 15 * 60 * 1000)
        : (Date.now() + rules.minLeadHours * 3600 * 1000);
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var slots = [];
      for (var h = 0; h < 24; h++) {
        for (var mm = 0; mm < 60; mm += 15) {
          var ts = pad(h) + ':' + pad(mm);
          var slotMs = epochFromBj(dateStr, ts);
          var disabled = Number.isFinite(slotMs) && slotMs < minMs;
          var sel = ts === selectedTime;
          slots.push(
            '<button type="button" class="bw-time-slot' + (sel ? ' is-selected' : '') + '" ' +
              'data-pick-time="' + ts + '" data-time-target="' + targetKey + '"' +
              (disabled ? ' disabled' : '') + '>' + ts + '</button>'
          );
        }
      }
      return (
        '<div class="bw-drawer" role="dialog" aria-label="' + escHtml(t('Select time', '选择时间')) + '">' +
          '<div class="bw-time-panel">' +
            '<div class="bw-time-head">' +
              '<span>' + escHtml(t('All times in Beijing Time (GMT+8)', '以下均为北京时间（GMT+8）')) + '</span>' +
              '<span>' + escHtml(formatDisplayDate(dateStr)) + '</span>' +
            '</div>' +
            '<div class="bw-time-grid">' + slots.join('') + '</div>' +
          '</div>' +
        '</div>'
      );
    }

    function renderSuggestDrawer(roleKey) {
      if (!state.suggestItems.length) return '';
      var listId = uid + '-' + roleKey + '-list';
      return (
        '<div class="bw-drawer">' +
          '<ul id="' + listId + '" class="bw-suggest-list" role="listbox">' +
            state.suggestItems.map(function (it, i) {
              return (
                '<li role="option" class="bw-option' + (i === state.suggestActiveIdx ? ' is-active' : '') + '" aria-selected="' + (i === state.suggestActiveIdx) + '" data-opt-role="' + roleKey + '" data-opt-idx="' + i + '">' +
                  PIN_SVG +
                  '<span>' +
                    '<span class="bw-option__name">' + escHtml(it.name || it.address) + '</span>' +
                    '<span class="bw-option__addr">' + escHtml((it.city ? it.city + ' · ' : '') + (it.address || '')) + '</span>' +
                  '</span>' +
                '</li>'
              );
            }).join('') +
          '</ul>' +
        '</div>'
      );
    }

    function positionJellyThumb(bounce) {
      var seg = container.querySelector('.bw-jelly-seg');
      var thumb = container.querySelector('.bw-jelly-thumb');
      var active = container.querySelector('.bw-jelly-btn[aria-checked="true"]');
      if (!seg || !thumb || !active) return;
      var x = active.offsetLeft;
      var w = active.offsetWidth;
      thumb.style.setProperty('--jelly-x', x + 'px');
      thumb.style.setProperty('--jelly-w', w + 'px');
      if (bounce) {
        thumb.classList.remove('is-bouncing');
        void thumb.offsetWidth;
        thumb.classList.add('is-bouncing');
      }
    }

    function render() {
      var isIntercity = state.tab === 'charter' && state.charterType === 'INTERCITY_TRIP';
      var showDest = state.tab === 'city' || isIntercity;
      var isSingleLoc = state.tab === 'charter' && !isIntercity;
      var barClass = onPhoto ? 'bw-glass-bar' : 'bw-glass-bar bw-glass-bar--light';
      var segClass = onPhoto ? 'bw-jelly-seg' : 'bw-jelly-seg bw-jelly-seg--light';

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

      var locCols = '';
      if (state.tab === 'airport') {
        var airportCol =
          '<div class="bw-col">' +
            '<label class="bw-label" for="' + uid + '-airport">' + escHtml(t('Airport', '机场')) + '</label>' +
            '<div class="bw-underline-ctrl">' +
              '<select id="' + uid + '-airport" class="bw-select-inline" data-airport-select aria-required="true">' +
                buildAirportOptions(state.airportId) +
              '</select>' +
              CHEVRON_SVG +
            '</div>' +
          '</div>';
        var otherCol = state.airportDir === 'pickup'
          ? renderAddressCol('dest', 'Drop-off location', '下车地点', 'Hotel, office, address…', '酒店、写字楼或地址…', state.dest)
          : renderAddressCol('origin', 'Pickup location', '上车地点', 'Hotel, office, address…', '酒店、写字楼或地址…', state.origin);
        locCols = state.airportDir === 'pickup' ? (airportCol + otherCol) : (otherCol + airportCol);
      } else {
        locCols = renderAddressCol('origin', 'Pickup location', '上车地点', 'Address, hotel, station…', '酒店、机场或地址…', state.origin);
        if (showDest) {
          locCols += renderAddressCol('dest', 'Drop-off location', '下车地点', 'Destination address…', '目的地详细地址…', state.dest);
        }
      }

      var timeLabel = (state.tab === 'airport' && state.airportDir === 'pickup')
        ? t('Arrival time', '落地时间')
        : t('Pickup time', '用车时间');

      var dateCol =
        '<div class="bw-col">' +
          '<span class="bw-label">' + escHtml(t('Date', '日期')) + '</span>' +
          '<div class="bw-underline-ctrl' + (state.openPanel === 'date' ? ' is-open' : '') + '">' +
            '<button type="button" class="bw-trigger" data-open-panel="date" aria-expanded="' + (state.openPanel === 'date') + '">' +
              escHtml(formatDisplayDate(state.date)) +
            '</button>' +
            CHEVRON_SVG +
          '</div>' +
        '</div>';

      var timeCol =
        '<div class="bw-col bw-col--last-field">' +
          '<span class="bw-label">' + escHtml(timeLabel) + '</span>' +
          '<div class="bw-underline-ctrl' + (state.openPanel === 'time' ? ' is-open' : '') + '">' +
            '<button type="button" class="bw-trigger" data-open-panel="time" aria-expanded="' + (state.openPanel === 'time') + '">' +
              escHtml(state.time) +
            '</button>' +
            CHEVRON_SVG +
          '</div>' +
        '</div>';

      var returnRow = '';
      if (isIntercity && state.direction === 'ROUND_TRIP') {
        returnRow =
          '<div class="bw-return-row">' +
            '<div class="bw-col" style="border:0;padding:0;">' +
              '<span class="bw-label">' + escHtml(t('Return date', '返程日期')) + '</span>' +
              '<div class="bw-underline-ctrl' + (state.openPanel === 'rdate' ? ' is-open' : '') + '">' +
                '<button type="button" class="bw-trigger" data-open-panel="rdate">' + escHtml(formatDisplayDate(state.returnDate)) + '</button>' +
                CHEVRON_SVG +
              '</div>' +
            '</div>' +
            '<div class="bw-col" style="border:0;padding:0;">' +
              '<span class="bw-label">' + escHtml(t('Return time', '返程时间')) + '</span>' +
              '<div class="bw-underline-ctrl' + (state.openPanel === 'rtime' ? ' is-open' : '') + '">' +
                '<button type="button" class="bw-trigger" data-open-panel="rtime">' + escHtml(state.returnTime) + '</button>' +
                CHEVRON_SVG +
              '</div>' +
            '</div>' +
          '</div>';
      }

      var drawerHtml = '';
      if (state.openPanel === 'date' || state.openPanel === 'rdate') drawerHtml = renderCalendarDrawer(state.openPanel);
      else if (state.openPanel === 'time' || state.openPanel === 'rtime') drawerHtml = renderTimeDrawer(state.openPanel);
      else if (state.openPanel === 'suggest:origin') drawerHtml = renderSuggestDrawer('origin');
      else if (state.openPanel === 'suggest:dest') drawerHtml = renderSuggestDrawer('dest');

      var fbHtml = state.feedback
        ? '<div class="bw-feedback bw-feedback--' + escHtml(state.feedbackType || 'hint') + '" aria-live="polite">' + escHtml(state.feedback) + '</div>'
        : '<div class="bw-feedback" aria-live="polite"></div>';

      container.innerHTML =
        '<div class="bw-root">' +
          '<div class="bw-seg-wrap">' +
            '<div class="' + segClass + '" role="radiogroup" aria-label="' + escHtml(t('Booking type', '预订类型')) + '">' +
              '<span class="bw-jelly-thumb" aria-hidden="true"></span>' +
              '<button type="button" class="bw-jelly-btn" role="radio" aria-checked="' + (state.tab === 'airport') + '" data-tab="airport">' + escHtml(t('Airport', '接送机')) + '</button>' +
              '<button type="button" class="bw-jelly-btn" role="radio" aria-checked="' + (state.tab === 'city') + '" data-tab="city">' + escHtml(t('City', '市内用车')) + '</button>' +
              '<button type="button" class="bw-jelly-btn" role="radio" aria-checked="' + (state.tab === 'charter') + '" data-tab="charter">' + escHtml(t('Charter', '包车·跨城')) + '</button>' +
            '</div>' +
          '</div>' +
          '<form class="' + barClass + '" novalidate>' +
            subBar +
            '<div class="bw-row' + (isSingleLoc ? ' bw-row--single-loc' : '') + '">' +
              locCols +
              dateCol +
              timeCol +
              '<div class="bw-submit-col">' +
                '<button type="submit" class="ly-btn ly-btn--primary bw-submit-btn">' +
                  escHtml(options.submitLabel || t('View options', '选择车型')) +
                '</button>' +
              '</div>' +
            '</div>' +
            returnRow +
            drawerHtml +
            fbHtml +
          '</form>' +
        '</div>';

      positionJellyThumb(state.bounceJelly);
      state.bounceJelly = false;
      bindEvents();
    }

    function updateSoftLeadHint() {
      var ms = epochFromBj(state.date, state.time);
      if (!Number.isFinite(ms)) return;
      var minMs = Date.now() + rules.minLeadHours * 3600 * 1000;
      var sugMs = Date.now() + rules.suggestedLeadHours * 3600 * 1000;
      if (ms >= minMs && ms < sugMs) {
        state.feedback = t(
          'We recommend booking at least ' + rules.suggestedLeadHours + ' hours in advance.',
          '建议至少提前 ' + rules.suggestedLeadHours + ' 小时预约。'
        );
        state.feedbackType = 'hint';
      } else if (state.feedbackType === 'hint') {
        state.feedback = '';
        state.feedbackType = '';
      }
    }

    function pickSuggestion(role, item) {
      if (!item) return;
      state[role] = {
        address: item.address || item.name || '',
        city: item.city || state[role].city || '广州',
        lat: typeof item.lat === 'number' ? item.lat : null,
        lng: typeof item.lng === 'number' ? item.lng : null,
        fromSuggestion: true,
      };
      state.openPanel = null;
      state.suggestItems = [];
      state.suggestActiveIdx = -1;
      state.feedback = '';
      render();
    }

    function bindEvents() {
      var tabBtns = Array.prototype.slice.call(container.querySelectorAll('[data-tab]'));
      tabBtns.forEach(function (btn, idx) {
        btn.addEventListener('click', function () {
          var next = btn.getAttribute('data-tab');
          if (next === state.tab) return;
          state.tab = next;
          state.openPanel = null;
          state.feedback = '';
          state.bounceJelly = true;
          render();
        });
        btn.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            var dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
            var target = tabBtns[(idx + dir + tabBtns.length) % tabBtns.length];
            state.tab = target.getAttribute('data-tab');
            state.openPanel = null;
            state.bounceJelly = true;
            render();
            var focused = container.querySelector('[data-tab="' + state.tab + '"]');
            if (focused) focused.focus();
          }
        });
      });

      container.querySelectorAll('[data-airport-dir]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.airportDir = btn.getAttribute('data-airport-dir');
          state.openPanel = null;
          render();
        });
      });
      container.querySelectorAll('[data-charter-type]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.charterType = btn.getAttribute('data-charter-type');
          if (state.charterType !== 'INTERCITY_TRIP') state.direction = 'ONE_WAY';
          state.openPanel = null;
          render();
        });
      });
      container.querySelectorAll('[data-trip-dir]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.direction = btn.getAttribute('data-trip-dir');
          state.openPanel = null;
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
          state[sel.getAttribute('data-city-role')].city = sel.value;
        });
      });

      // Open/close calendar & time drawers
      container.querySelectorAll('[data-open-panel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var p = btn.getAttribute('data-open-panel');
          state.openPanel = state.openPanel === p ? null : p;
          if (p === 'date' || p === 'rdate') {
            var ds = p === 'rdate' ? state.returnDate : state.date;
            if (ds) {
              var parts = ds.split('-').map(Number);
              if (parts.length === 3) { state.calYear = parts[0]; state.calMonth = parts[1] - 1; }
            }
          }
          render();
        });
      });

      var prevM = container.querySelector('[data-cal-prev]');
      var nextM = container.querySelector('[data-cal-next]');
      if (prevM) prevM.addEventListener('click', function () {
        state.calMonth -= 1;
        if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
        render();
      });
      if (nextM) nextM.addEventListener('click', function () {
        state.calMonth += 1;
        if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
        render();
      });

      container.querySelectorAll('[data-pick-date]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var ds = btn.getAttribute('data-pick-date');
          var target = btn.getAttribute('data-date-target');
          if (target === 'rdate') {
            state.returnDate = ds;
            state.openPanel = 'rtime';
          } else {
            state.date = ds;
            state.openPanel = 'time';
            updateSoftLeadHint();
          }
          render();
        });
      });

      container.querySelectorAll('[data-pick-time]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var ts = btn.getAttribute('data-pick-time');
          var target = btn.getAttribute('data-time-target');
          if (target === 'rtime') state.returnTime = ts;
          else {
            state.time = ts;
            updateSoftLeadHint();
          }
          state.openPanel = null;
          render();
        });
      });

      // Address inputs + debounced glass suggestions
      container.querySelectorAll('[data-addr-input]').forEach(function (input) {
        var role = input.getAttribute('data-addr-input');
        input.addEventListener('input', function () {
          var q = input.value.trim();
          state[role].address = q;
          state[role].lat = null;
          state[role].lng = null;
          state[role].fromSuggestion = false;
          if (suggestTimer) clearTimeout(suggestTimer);
          if (suggestController) suggestController.abort();
          if (q.length < 2) {
            if (state.openPanel === 'suggest:' + role) {
              state.openPanel = null;
              state.suggestItems = [];
              render();
              var reInput = container.querySelector('[data-addr-input="' + role + '"]');
              if (reInput) { reInput.focus(); reInput.setSelectionRange(q.length, q.length); }
            }
            return;
          }
          suggestTimer = setTimeout(function () {
            if (document.activeElement !== input) return;
            suggestController = new AbortController();
            var signal = suggestController.signal;
            if (!global.LyctBookingApi) return;
            global.LyctBookingApi.suggest(q, state[role].city, signal)
              .then(function (data) {
                if (signal.aborted || document.activeElement !== input || input.value.trim() !== q) return;
                state.suggestItems = (data && Array.isArray(data.places)) ? data.places.slice(0, 6) : [];
                state.suggestActiveIdx = -1;
                state.openPanel = state.suggestItems.length ? ('suggest:' + role) : null;
                render();
                var reInput = container.querySelector('[data-addr-input="' + role + '"]');
                if (reInput) { reInput.focus(); reInput.setSelectionRange(reInput.value.length, reInput.value.length); }
              })
              .catch(function () {});
          }, 300);
        });

        input.addEventListener('keydown', function (e) {
          if (state.openPanel !== 'suggest:' + role || !state.suggestItems.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            state.suggestActiveIdx = (state.suggestActiveIdx + 1) % state.suggestItems.length;
            render();
            var r1 = container.querySelector('[data-addr-input="' + role + '"]');
            if (r1) r1.focus();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            state.suggestActiveIdx = (state.suggestActiveIdx - 1 + state.suggestItems.length) % state.suggestItems.length;
            render();
            var r2 = container.querySelector('[data-addr-input="' + role + '"]');
            if (r2) r2.focus();
          } else if (e.key === 'Enter' && state.suggestActiveIdx >= 0) {
            e.preventDefault();
            pickSuggestion(role, state.suggestItems[state.suggestActiveIdx]);
          } else if (e.key === 'Escape') {
            state.openPanel = null;
            render();
          }
        });
      });

      container.querySelectorAll('[data-opt-idx]').forEach(function (li) {
        li.addEventListener('mousedown', function (e) {
          e.preventDefault();
          pickSuggestion(li.getAttribute('data-opt-role'), state.suggestItems[Number(li.getAttribute('data-opt-idx'))]);
        });
      });

      var form = container.querySelector('form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          handleSubmit();
        });
      }
    }

    function showError(msg) {
      state.feedback = msg;
      state.feedbackType = 'error';
      render();
    }

    function handleSubmit() {
      state.feedback = '';
      state.feedbackType = '';

      var orderType = getOrderType();
      var isIntercity = orderType === 'INTERCITY_TRIP';
      var originObj, destObj = null;

      if (state.tab === 'airport') {
        var ap = airports.find(function (a) { return a.id === state.airportId; }) || airports[0];
        if (!ap) return showError(t('Please select an airport.', '请选择机场。'));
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
          if (!destObj.address) return showError(t('Please enter your drop-off address.', '请填写下车地点。'));
        } else {
          originObj = {
            address: (state.origin.address || '').trim(),
            city: state.origin.city || ap.city,
            lat: state.origin.lat,
            lng: state.origin.lng,
          };
          destObj = apPoint;
          if (!originObj.address) return showError(t('Please enter your pickup address.', '请填写上车地点。'));
        }
      } else {
        originObj = {
          address: (state.origin.address || '').trim(),
          city: state.origin.city || '',
          lat: state.origin.lat,
          lng: state.origin.lng,
        };
        if (!originObj.address) return showError(t('Please enter a pickup location.', '请填写上车地点。'));
        if (!originObj.city) return showError(t('Please select a city.', '请选择城市。'));
        if (isIntercity && (originObj.lat == null || originObj.lng == null)) {
          return showError(t('Intercity rides require choosing an address from the dropdown.', '跨城用车请从地址联想结果中选择起点。'));
        }
        if (state.tab === 'city' || isIntercity) {
          destObj = {
            address: (state.dest.address || '').trim(),
            city: state.dest.city || '',
            lat: state.dest.lat,
            lng: state.dest.lng,
          };
          if (!destObj.address) return showError(t('Please enter a drop-off location.', '请填写下车地点。'));
          if (!destObj.city) return showError(t('Please select a destination city.', '请选择目的地城市。'));
          if (isIntercity && (destObj.lat == null || destObj.lng == null)) {
            return showError(t('Intercity rides require choosing a destination from the dropdown.', '跨城用车请从地址联想结果中选择目的地。'));
          }
        }
      }

      var useMs = epochFromBj(state.date, state.time);
      var minMs = Date.now() + rules.minLeadHours * 3600 * 1000;
      if (!Number.isFinite(useMs) || useMs < minMs) {
        return showError(t(
          'Pickup time must be at least ' + rules.minLeadHours + ' hours from now (Beijing Time).',
          '用车时间至少需提前 ' + rules.minLeadHours + ' 小时（北京时间）。'
        ));
      }

      var returnIso = null;
      if (isIntercity && state.direction === 'ROUND_TRIP') {
        var retMs = epochFromBj(state.returnDate, state.returnTime);
        if (!Number.isFinite(retMs) || retMs <= useMs) {
          return showError(t('Return time must be after pickup time.', '返程时间需晚于去程用车时间。'));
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
        // Codex P1-1: fresh idempotency key per new homepage draft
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

    var onResize = function () { positionJellyThumb(false); };
    global.addEventListener('resize', onResize, { passive: true });
    var mo = new MutationObserver(function () { render(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

    render();
    return { rerender: render, destroy: function () { mo.disconnect(); global.removeEventListener('resize', onResize); } };
  }

  global.LyctBookingWidget = {
    mount: mount,
    DRAFT_KEY: DRAFT_KEY,
  };
})(window);
