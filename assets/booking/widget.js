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
  var TIME_STEP_MINUTES = 10;
  var HOT_CITIES = ['广州', '深圳', '上海', '北京', '香港', '澳门', '杭州', '成都', '南京', '苏州', '重庆', '西安', '厦门', '三亚', '武汉', '天津', '珠海', '佛山', '东莞'];
  // Conventional English names and ambiguous romanizations in the source directory.
  var CITY_NAMES_EN = {
    '香港': 'Hong Kong', '澳门': 'Macau', '台北': 'Taipei', '新北': 'New Taipei',
    '高雄': 'Kaohsiung', '嘉义': 'Chiayi', '西安': "Xi'an", '延安': "Yan'an",
    '淮安': "Huai'an", '吉安': "Ji'an", '泰安': "Tai'an", '雅安': "Ya'an",
    '六安': "Lu'an", '广安': "Guang'an", '哈尔滨': 'Harbin', '呼和浩特': 'Hohhot',
    '乌鲁木齐': 'Ürümqi', '拉萨': 'Lhasa', '喀什地区': 'Kashgar', '和田地区': 'Hotan',
    '鄂尔多斯': 'Ordos', '日喀则': 'Shigatse', '吐鲁番': 'Turpan', '齐齐哈尔': 'Qiqihar',
    '呼伦贝尔': 'Hulunbuir', '克拉玛依': 'Karamay', '佳木斯': 'Jiamusi',
    '苏州': 'Suzhou (Jiangsu)', '宿州': 'Suzhou (Anhui)', '福州': 'Fuzhou (Fujian)',
    '抚州': 'Fuzhou (Jiangxi)', '台州': 'Taizhou (Zhejiang)', '泰州': 'Taizhou (Jiangsu)',
    '宜春': 'Yichun (Jiangxi)', '伊春': 'Yichun (Heilongjiang)', '榆林': 'Yulin (Shaanxi)',
    '玉林': 'Yulin (Guangxi)', '澳门特别行政区': 'Macau', '香港特别行政区': 'Hong Kong'
  };
  function searchKey(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s'’()-]/g, '');
  }
  function makeCity(name, pinyin) {
    var english = CITY_NAMES_EN[name] || pinyin.charAt(0).toUpperCase() + pinyin.slice(1);
    return { value: name, zh: name, en: english, keys: [name, english, pinyin] };
  }

  var STATION_DIRECTIONS = { north: '北', south: '南', east: '东', west: '西' };

  function railwayStationQuery(query, city) {
    var parts = /^(.+?)\s+(north|south|east|west)\s+(?:railway|train)\s+station$/i.exec(query);
    if (!parts || !city) return null;
    var cityName = city.en.replace(/\s*\([^)]*\)$/, '');
    var cityKey = searchKey(parts[1]);
    if (![cityName, city.en, city.keys[2]].some(function (name) { return searchKey(name) === cityKey; })) return null;
    var direction = parts[2].toLowerCase();
    return {
      keyword: city.zh + STATION_DIRECTIONS[direction] + '站',
      label: cityName + ' ' + direction.charAt(0).toUpperCase() + direction.slice(1) + ' Railway Station'
    };
  }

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

  function cityDirectory(airports, cities) {
    var byName = new Map(cities.map(function (c) { return [c.nameZh, makeCity(c.nameZh, c.pinyin)]; }));
    airports.forEach(function (a) {
      if (!byName.has(a.city) && a.cityPinyin) byName.set(a.city, makeCity(a.city, a.cityPinyin));
    });
    return byName;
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
    var step = TIME_STEP_MINUTES * 60 * 1000;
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

  function formatDisplayTime(time, padHour) {
    if (!time || isZh()) return time;
    var hour = Number(time.slice(0, 2));
    var clockHour = String(hour % 12 || 12);
    return (padHour ? clockHour.padStart(2, '0') : clockHour) + time.slice(2) + (hour >= 12 ? ' PM' : ' AM');
  }

  function isHongKong(city) {
    return city === '香港' || city === '香港特别行政区';
  }

  function timeZoneLabel(city) {
    return isHongKong(city) ? t('Hong Kong time', '香港时间') : t('China time', '北京时间');
  }

  function formatJourneyTime(iso, city) {
    var epoch = Date.parse(iso);
    if (!Number.isFinite(epoch)) return '';
    var parts = bjPartsFromEpoch(epoch);
    var day = formatDisplayDate(parts.date);
    if (isZh()) {
      day = parts.year + '年' + day;
    } else {
      day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Asia/Shanghai' }).format(epoch) + ', ' + day;
    }
    return day + ' · ' + formatDisplayTime(parts.time) + ' (' + timeZoneLabel(city) + ', GMT+8)';
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function legTimeHtml(date, time) {
    var clock = formatDisplayTime(time) || (date ? t('Select a time', '选择时间') : '');
    var day = escHtml(formatDisplayDate(date));
    return (date ? day : '<span data-empty-value>' + day + '</span>') +
      (time ? '<small>' : '<small data-empty-value>') + escHtml(clock) + '</small>';
  }

  var CHEVRON_SVG = '<svg class="bw-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';

  var GUIDE_COPY = {
    airportDropoff: ['Where should we pick you up?', '从哪里出发送机？',
      'Enter your pickup address.', '输入上车地址。'],
    charterOrigin: ['Where does your charter start?', '包车从哪里出发？',
      'Enter the first stop on your itinerary.', '输入行程的第一站。'],
    intercityOrigin: ['Where are you leaving from?', '从哪座城市出发？',
      'Choose a pickup address from the suggestions.', '请从联想列表选择上车地点。'],
    intercityDest: ['Where are you headed?', '要去哪座城市？',
      'Choose a drop-off address from the suggestions.', '请从联想列表选择下车地点。'],
    origin: ['Where shall we meet you?', '从哪里出发？',
      'Enter your hotel, office or station.', '输入酒店、写字楼或车站名称。'],
    dest: ['Where shall we drop you off?', '想在哪里下车？',
      'Enter a destination or a nearby landmark.', '输入目的地或附近的地标。'],
    arrivalDest: ['Where to after landing?', '落地后想去哪里？',
      'Enter your hotel, address or nearest landmark.', '输入酒店、门牌地址或附近的地标。'],
    schedule: ['Plan your pickup time.', '安排您的出发时间。',
      'Choose a date and local time.', '请按当地时间选择用车日期和时间。'],
    arrivalSchedule: ['When does your flight land?', '您的航班几点落地？',
      'Use the arrival time on your ticket.', '请按机票填写落地日期和时间。'],
    roundTripSchedule: ['Set both legs of your trip.', '安排去程和返程。',
      'Choose dates and times for both legs.', '请选择去程和返程的日期与时间。']
  };

  function mount(container, options) {
    options = options || {};
    var onPhoto = Boolean(options.onPhoto);
    var initial = options.initial || null;
    var preferredVehicle = initial && initial.preferredVehicle || null;
    var rules = { minLeadHours: 2, suggestedLeadHours: 4 };

    var def = defaultBjDateTime(4);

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
      returnDate: '',
      returnTime: '',
      openPanel: null, // date, time, rdate or rtime
      guideField: '',
      calYear: def.year,
      calMonth: def.month,

      feedback: '',
      feedbackType: '',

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
      if (state.tab === 'airport') state.airportId = initial.airportId || '';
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
    var airportChoices = [];
    var ready = false;
    var timeEdited = false;
    var returnEdited = Boolean(initial && initial.returnTime);
    function suggestReturn() {
      var departure = epochFromBj(state.date, state.time);
      if (returnEdited) {
        if (state.returnDate && (state.returnDate < state.date || epochFromBj(state.returnDate, state.returnTime) <= departure)) {
          state.returnDate = '';
          state.returnTime = '';
        }
        return;
      }
      var next = bjPartsFromEpoch(departure + 24 * 3600 * 1000);
      state.returnDate = next.date;
      state.returnTime = next.time;
    }
    suggestReturn();
    var destroyed = false;
    var uid = 'bw-' + Math.random().toString(36).slice(2, 7);
    var suggestTimer = null;
    var suggestController = null;
    var suggestionCache = new Map();
    var restoringAddressFocus = false;
    var homeCollapsedHeight = 0;
    var homeStart;
    var homeLayout;
    var pointerDown = false;
    var pausedLayout;
    var pointerReleaseTimer;
    var viewportFrame;
    var needsViewportLayout = false;
    var baseViewportWidth = innerWidth;
    var baseViewportHeight = innerHeight;
    var activeDirectory;
    var segment;
    var segmentSlider;
    var segmentResizeObserver = null;
    var observedSegmentSize;
    var measuredSegmentSize;
    var sliderFrame = null;
    var sliderPosition;
    var sliderAnimation;
    var sliderStartX;
    var placeData = global.LyctBookingPlaces;
    var placeDataReady = placeData.load();

    // Load the local directories independently of the network request for lead-time rules.
    if (global.LyctBookingApi) {
      global.LyctBookingApi.rules().then(function (res) {
        var booking = res && res.rules && res.rules.booking;
        if (destroyed || !booking) return;
        var previousMinLeadHours = rules.minLeadHours;
        if (typeof booking.minLeadHours === 'number') rules.minLeadHours = booking.minLeadHours;
        if (typeof booking.suggestedLeadHours === 'number') rules.suggestedLeadHours = booking.suggestedLeadHours;
        if (!initial && !timeEdited) {
          var next = defaultBjDateTime(Math.max(rules.suggestedLeadHours, rules.minLeadHours + 1));
          state.date = next.date;
          state.time = next.time;
          suggestReturn();
          if (!state.openPanel) {
            state.calYear = next.year;
            state.calMonth = next.month;
          }
          // Preserve search input focus and partially composed text.
          var dateButton = container.querySelector('[data-open-panel="date"]');
          var timeButton = container.querySelector('[data-open-panel="time"]');
          if (dateButton && timeButton) {
            dateButton.textContent = formatDisplayDate(next.date);
            timeButton.textContent = formatDisplayTime(next.time);
          } else if (dateButton) {
            dateButton.innerHTML = legTimeHtml(state.date, state.time);
            var returnButton = container.querySelector('[data-open-panel="rdate"]');
            if (returnButton) returnButton.innerHTML = legTimeHtml(state.returnDate, state.returnTime);
          }
          var quoteLink = container.querySelector('[data-bw-quote]');
          if (quoteLink) quoteLink.href = quoteChannel().url;
        } else if (state.openPanel && rules.minLeadHours !== previousMinLeadHours) {
          var drawer = container.querySelector('.bw-drawer');
          var refocus = drawer && drawer.contains(document.activeElement);
          render();
          if (refocus) focusDrawer();
        }
      }).catch(function () {});
    }
    Promise.all([loadAirports(), loadCities()]).then(function (res) {
      if (destroyed) return;
      ready = true;
      airports = res[0];
      if (initial && state.tab === 'airport' && !airports.some(function (a) { return a.id === state.airportId; })) {
        var airportPoint = state.airportDir === 'pickup' ? initial.origin : initial.dest;
        var match = airportPoint && airports.find(function (a) {
          return a.nameEn === airportPoint.nameEn || a.nameEn === airportPoint.address || a.nameZh === airportPoint.address;
        });
        state.airportId = match ? match.id : '';
      }
      var byName = cityDirectory(airports, res[1]);
      cities = HOT_CITIES.map(function (name) { return byName.get(name); }).filter(Boolean)
        .concat(Array.from(byName.values()).filter(function (c) { return !HOT_CITIES.includes(c.value); }));
      airportChoices = airports.map(function (a) {
        var city = byName.get(a.city);
        return { value: a.id, zh: a.nameZh + ' (' + a.id + ')', en: a.nameEn + ' (' + a.id + ')',
          keys: [a.id, a.nameZh, a.nameEn, a.city, a.cityPinyin || '', city ? city.en : ''] };
      });

      render();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
          if (!destroyed) scheduleSlider();
        });
      }
    });

    function cityChoice(name) {
      if (!name) return;
      function normalize(value) { return value.replace(/(?:特别行政区|自治州|地区|盟|市)$/, ''); }
      var key = normalize(name);
      return cities.find(function (city) { return normalize(city.value) === key; });
    }

    function quoteChannel() {
      var airport = airports.find(function (a) { return a.id === state.airportId; });
      var pickup = state.tab === 'airport' && state.airportDir === 'pickup';
      var dropoff = state.tab === 'airport' && state.airportDir === 'dropoff';
      var intercity = state.tab === 'charter' && state.charterType === 'INTERCITY_TRIP';
      var labels = {
        AIRPORT_PICKUP_DOMESTIC: t('Airport pickup', '接机'), AIRPORT_DROPOFF_DOMESTIC: t('Airport drop-off', '送机'),
        CITY_TRIP: t('City ride', '市内用车'), HALF_DAY_CHARTER: t('Half-day charter', '半日包车'),
        FULL_DAY_CHARTER: t('Full-day charter', '全日包车'), INTERCITY_TRIP: t('Intercity ride', '跨城用车')
      };
      function cityLabel(value) {
        var city = cityChoice(value);
        return city ? t(city.en, city.zh) : '';
      }
      return global.LyctBookingConcierge.chat({
        service: labels[getOrderType()],
        pickup: formatJourneyTime(isoBj(state.date, state.time), pickup && airport ? airport.city : state.origin.city),
        returnAt: intercity && state.direction === 'ROUND_TRIP' && epochFromBj(state.returnDate, state.returnTime) > epochFromBj(state.date, state.time)
          ? formatJourneyTime(isoBj(state.returnDate, state.returnTime), state.dest.city) : '',
        originCity: cityLabel(pickup ? airport && airport.city : state.origin.city),
        destCity: state.tab === 'charter' && !intercity ? '' : cityLabel(dropoff ? airport && airport.city : state.dest.city)
      });
    }

    function renderPicker(role, value, label) {
      var airport = role === 'airport';
      var selected = airport ? airportChoices.find(function (a) { return a.value === value; }) : cityChoice(value);
      var display = selected ? t(selected.en, selected.zh) : t('Select', value || '选择');
      var id = uid + '-' + role + '-picker';
      return '<div class="bw-picker' + (airport ? ' bw-picker--airport' : '') + '" data-picker="' + role + '">' +
        '<button id="' + id + '" class="bw-picker-button" type="button" aria-expanded="false" aria-controls="' + id + '-panel" ' +
          'aria-label="' + escHtml(label + ' · ' + display) + '">' +
          (selected ? '<span>' : '<span data-empty-value>') + escHtml(display) + '</span>' + CHEVRON_SVG + '</button>' +
        '<div class="bw-picker-panel" id="' + id + '-panel" hidden>' +
          '<input class="bw-picker-search" type="text" autocomplete="off" role="combobox" ' +
            'aria-label="' + escHtml(label) + '" aria-expanded="false" aria-autocomplete="list" aria-controls="' + id + '-list" ' +
            'placeholder="' + escHtml(airport ? t('Search airport or code', '搜索机场或三字码') : t('Search city', '输入城市名或拼音')) + '" />' +
          '<ul id="' + id + '-list" role="listbox" aria-label="' + escHtml(label) + '"></ul>' +
          '<div class="bw-picker-empty" role="status"></div>' +
        '</div></div>';
    }

    function changeCity(role, city) {
      if (state[role].city === city) return;
      state[role] = { address: '', city: city, lat: null, lng: null, fromSuggestion: false };
    }

    function visibleViewport() {
      var viewport = global.visualViewport;
      if (!viewport) return { top: 0, left: 0, width: innerWidth, height: innerHeight, scale: 1 };
      // DOM rectangles are in layout viewport coordinates. iOS WebKit may
      // report the page origin as offsetTop while the keyboard pans the page.
      return {
        top: Number.isFinite(viewport.pageTop) ? viewport.pageTop - global.scrollY : viewport.offsetTop,
        left: Number.isFinite(viewport.pageLeft) ? viewport.pageLeft - global.scrollX : viewport.offsetLeft,
        width: viewport.width,
        height: viewport.height,
        scale: viewport.scale
      };
    }

    function activeAddressInput() {
      if (state.guideField !== 'origin' && state.guideField !== 'dest') return null;
      return container.querySelector('[data-addr-input="' + state.guideField + '"]');
    }

    function placeAddressContact(input) {
      var link = container.querySelector('[data-bw-quote]');
      if (!link) return;
      var destination = input ? input.parentElement.querySelector('.bw-address-contact') :
        container.querySelector('.bw-help-line');
      if (destination && link.parentElement !== destination) destination.prepend(link);
    }

    function revealKeyboardAddress(form, input) {
      if (!input || !form.parentElement.classList.contains('is-keyboard-open')) return;
      var rect = form.getBoundingClientRect();
      var field = input.getBoundingClientRect();
      var list = input.parentElement.querySelector('.bw-address-results:not([hidden])');
      var contact = input.parentElement.querySelector('.bw-address-contact');
      var contentTop = rect.top + 8;
      var contentBottom = rect.bottom - 8;
      var wantedBottom = list ? list.getBoundingClientRect().bottom : contact.getBoundingClientRect().bottom;
      if (field.top < contentTop) form.scrollTop += field.top - contentTop;
      else if (wantedBottom > contentBottom) {
        form.scrollTop += Math.min(field.top - contentTop, wantedBottom - contentBottom);
      }
    }

    function positionHomeForm(animate) {
      if (!onPhoto || pointerDown) return;
      var host = container.querySelector('.bw-form-host');
      if (!host) return;
      var form = host.firstElementChild;
      var tabs = host.previousElementSibling;
      var expanded = Boolean(state.guideField || state.openPanel);
      var mobileInput = innerWidth < 960 ? activeAddressInput() : null;
      var start = homeStart;
      homeStart = null;
      if (!expanded && !host.classList.contains('is-expanded') && !(start && start.expanded)) return;
      container.classList.remove('home-enter');

      var viewport = visibleViewport();
      if (innerWidth !== baseViewportWidth) {
        baseViewportWidth = innerWidth;
        baseViewportHeight = innerHeight;
      } else {
        baseViewportHeight = Math.max(baseViewportHeight, innerHeight);
      }
      var keyboard = Boolean(mobileInput && viewport.scale < 1.1 &&
        baseViewportHeight - viewport.height >= 110);
      host.classList.toggle('is-keyboard-open', keyboard);
      placeAddressContact(mobileInput);
      var bounds = host.getBoundingClientRect();
      var left = viewport.left + 8;
      var top = viewport.top + 8;
      var right = left + viewport.width - 16;
      var bottom = top + viewport.height - 16;
      if (keyboard) bottom -= Math.min(48, Math.max(0, viewport.height - 145));
      var nav = document.querySelector('.ly-nav');
      if (nav && bottom - top > 280) top = Math.max(top, nav.getBoundingClientRect().bottom + 8);

      var signature = [expanded, mobileInput && mobileInput.id, keyboard,
        bounds.left, bounds.top, bounds.width, top, right, bottom].join('/');
      var previous = homeLayout;
      if (previous && previous.host === host && previous.signature === signature) {
        if (keyboard) revealKeyboardAddress(form, mobileInput);
        return;
      }
      var from = start ? start.form : form.getBoundingClientRect();
      var fromTabs = start ? start.tabs : tabs.getBoundingClientRect();
      if (previous) {
        if (previous.animation) previous.animation.cancel();
        if (previous.tabAnimation) previous.tabAnimation.cancel();
      }

      var directoryOpen = form.querySelector('.bw-picker-panel:not([hidden])');
      var motion = animate !== false && !keyboard && !directoryOpen && !global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!expanded && !motion) {
        host.classList.remove('is-expanded');
        tabs.classList.remove('is-floating');
        form.scrollTop = 0;
        homeLayout = null;
        return;
      }

      var width = Math.min(bounds.width, right - left);
      var maxHeight = Math.max(0, bottom - top);
      var tabGap = tabs.offsetHeight + parseFloat(getComputedStyle(tabs).marginBottom);
      var naturalTabsTop = bounds.top - tabGap;
      host.style.setProperty('--bw-host-height', homeCollapsedHeight + 'px');
      host.style.setProperty('--bw-float-width', width + 'px');
      host.style.setProperty('--bw-float-left', Math.max(left, Math.min(bounds.left, right - width)) - bounds.left + 'px');
      host.style.setProperty('--bw-float-max-height', maxHeight + 'px');
      host.style.removeProperty('--bw-float-height');
      host.classList.add('is-expanded');

      var contentHeight = form.scrollHeight + form.offsetHeight - form.clientHeight;
      var moveTabs = expanded && !keyboard && contentHeight + tabGap <= maxHeight;
      if (moveTabs) top += tabGap;
      var height = Math.min(expanded ? contentHeight : homeCollapsedHeight, Math.max(0, bottom - top));
      var targetTop = Math.max(top, Math.min(bounds.top, bottom - height));
      host.style.setProperty('--bw-float-top', (targetTop - bounds.top) + 'px');
      host.style.setProperty('--bw-float-height', height + 'px');

      var tabsTop = moveTabs ? targetTop - tabGap : naturalTabsTop;
      tabs.style.setProperty('--bw-tabs-rise', (tabsTop - naturalTabsTop) + 'px');
      tabs.classList.toggle('is-floating', moveTabs || (motion && fromTabs.top !== tabsTop));

      var layout = { host: host, signature: signature };
      homeLayout = layout;
      function finish() {
        if (homeLayout !== layout) return;
        if (!expanded) {
          host.classList.remove('is-expanded');
          tabs.classList.remove('is-floating');
          form.scrollTop = 0;
          homeLayout = null;
          return;
        }
        tabs.classList.toggle('is-floating', moveTabs);
        var drawer = form.querySelector('.bw-drawer');
        if (drawer) scrollInside(form, drawer);
        if (keyboard) revealKeyboardAddress(form, mobileInput);
        form.querySelectorAll('.bw-address-results:not([hidden])').forEach(function (list) {
          positionChoices(list, list.previousElementSibling);
        });
      }
      if (!motion) {
        finish();
        return;
      }

      // Animate the glass edges, leaving the fields and text at their normal scale.
      var startHeight = Math.min(start && !start.expanded ? homeCollapsedHeight : from.height, maxHeight);
      var startTop = Math.max(top - (moveTabs ? tabGap : 0), Math.min(from.top, bottom - startHeight));
      var timing = { duration: 260, easing: 'cubic-bezier(.22,.75,.26,1)' };
      layout.animation = form.animate([
        {top: (startTop - bounds.top) + 'px', height: startHeight + 'px'},
        {top: (targetTop - bounds.top) + 'px', height: height + 'px'}
      ], timing);
      if (tabs.classList.contains('is-floating')) {
        layout.tabAnimation = tabs.animate([
          {top: (fromTabs.top - naturalTabsTop) + 'px'},
          {top: (tabsTop - naturalTabsTop) + 'px'}
        ], timing);
      }
      layout.animation.onfinish = finish;
    }

    function scrollInside(scroller, item) {
      var box = scroller.getBoundingClientRect();
      var rect = item.getBoundingClientRect();
      if (rect.top < box.top) scroller.scrollTop += rect.top - box.top;
      else if (rect.bottom > box.bottom) scroller.scrollTop += rect.bottom - box.bottom;
    }

    function positionChoices(panel, trigger) {
      var parent = panel.offsetParent;
      if (!parent || !trigger || (panel.classList.contains('bw-address-results') && panel.closest('.is-keyboard-open')) ||
          getComputedStyle(panel).position !== 'absolute') return;
      var field = trigger.closest('.bw-col').getBoundingClientRect();
      var origin = parent.getBoundingClientRect();
      var viewport = visibleViewport();
      var top = viewport.top;
      var left = viewport.left;
      var height = viewport.height;
      var width = viewport.width;
      var gap = 8;
      var floatingForm = trigger.closest('.bw-form-host.is-expanded .bw-glass-bar');
      if (floatingForm) {
        var formBox = floatingForm.getBoundingClientRect();
        var right = Math.min(left + width, formBox.right);
        var bottom = Math.min(top + height, formBox.bottom);
        top = Math.max(top, formBox.top);
        left = Math.max(left, formBox.left);
        width = right - left;
        height = bottom - top;
      }
      var above = field.top - top - 2 * gap;
      var below = top + height - field.bottom - 2 * gap;
      panel.style.removeProperty('--bw-panel-room');
      var upwards = panel.offsetHeight > below && above > below;
      var room = Math.max(0, upwards ? above : below);
      panel.style.setProperty('--bw-panel-room', room + 'px');
      var x = trigger.closest('.bw-underline-ctrl').getBoundingClientRect().left;
      x = Math.max(left + gap, Math.min(x, left + width - gap - panel.offsetWidth));
      var y = upwards ? field.top - gap - panel.offsetHeight : field.bottom + gap;
      panel.style.setProperty('--bw-panel-x', (x - origin.left - parent.clientLeft) + 'px');
      panel.style.setProperty('--bw-panel-y', (y - origin.top - parent.clientTop) + 'px');
    }

    function repositionChoices(event) {
      positionHomeForm(event ? false : undefined);
      var drawer = container.querySelector('.bw-drawer');
      if (drawer && innerWidth >= 640) {
        var row = drawer.parentElement.getBoundingClientRect();
        var guide = onPhoto && innerWidth >= 960 && container.querySelector('.bw-guide:not([hidden])');
        var minLeft = guide ? guide.getBoundingClientRect().right : row.left;
        var field = panelTrigger(state.openPanel).parentElement.getBoundingClientRect();
        var width = drawer.offsetWidth;
        var start = state.openPanel.endsWith('time') ? field.right - width : field.left;
        var offset = Math.max(0, Math.min(start, row.right - width) - minLeft);
        drawer.style.setProperty('--bw-drawer-offset', offset + 'px');
      }
      container.querySelectorAll('.bw-picker-panel:not([hidden]), .bw-address-results:not([hidden])').forEach(function (panel) {
        positionChoices(panel, panel.previousElementSibling);
      });
    }

    function scheduleViewportLayout(event) {
      if (!homeLayout && !activeDirectory && !state.openPanel && !state.guideField &&
          (onPhoto || !container.querySelector('.bw-address-results:not([hidden])'))) {
        if (event.type === 'resize' && innerWidth !== baseViewportWidth) {
          baseViewportWidth = innerWidth;
          baseViewportHeight = innerHeight;
        }
        return;
      }
      needsViewportLayout = needsViewportLayout || event.type === 'resize' || event.currentTarget === global.visualViewport;
      if (viewportFrame) return;
      viewportFrame = global.requestAnimationFrame(function () {
        viewportFrame = 0;
        var viewportChanged = needsViewportLayout;
        needsViewportLayout = false;
        if (destroyed || pointerDown) return;
        if (!viewportChanged && homeLayout && !activeDirectory &&
            !homeLayout.host.classList.contains('is-keyboard-open')) {
          var box = homeLayout.host.firstElementChild.getBoundingClientRect();
          if (box.top >= 8 && box.bottom <= innerHeight - 8) return;
        }
        repositionChoices(event);
      });
    }

    function bindPicker(picker) {
      var role = picker.dataset.picker;
      var airport = role === 'airport';
      var choices = airport ? airportChoices : cities;
      var button = picker.querySelector('button');
      var input = picker.querySelector('input');
      var panel = picker.querySelector('.bw-picker-panel');
      var list = picker.querySelector('ul');
      var results = [];
      var active = -1;

      function highlight(index) {
        if (list.children[active]) list.children[active].setAttribute('aria-selected', 'false');
        active = index;
        if (index < 0) input.removeAttribute('aria-activedescendant');
        else {
          list.children[index].setAttribute('aria-selected', 'true');
          input.setAttribute('aria-activedescendant', list.children[index].id);
          scrollInside(list, list.children[index]);
        }
      }
      function filter() {
        var query = searchKey(input.value.trim());
        results = choices.filter(function (c) {
          return c.keys.some(function (key) { return searchKey(key).includes(query); });
        });
        if (query) {
          function rank(c) {
            var keys = c.keys.map(searchKey);
            if (keys.includes(query)) return 0;
            return keys.some(function (key) { return key.startsWith(query); }) ? 1 : 2;
          }
          results.sort(function (a, b) { return rank(a) - rank(b); });
        }
        if (airport) results = results.slice(0, 6);
        list.innerHTML = results.map(function (c, i) {
          return '<li id="' + list.id + '-' + i + '" role="option" data-index="' + i +
            '" aria-selected="false">' + escHtml(t(c.en, c.zh)) + '</li>';
        }).join('');
        list.scrollTop = 0;
        picker.querySelector('.bw-picker-empty').textContent = results.length ? '' : t('No matches', '无匹配结果');
        highlight(-1);
        positionChoices(panel, button);
      }
      function close(restoreFocus) {
        if (activeDirectory === panel) activeDirectory = null;
        panel.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-expanded', 'false');
        updateGuide();
        if (restoreFocus) button.focus();
      }
      function open() {
        input.value = '';
        panel.hidden = false;
        activeDirectory = panel;
        if (onPhoto) state.guideField = '';
        updateGuide();
        filter();
        button.setAttribute('aria-expanded', 'true');
        input.setAttribute('aria-expanded', 'true');
        input.focus({ preventScroll: true });
      }
      function select(index) {
        var selected = results[index];
        if (!selected) return;
        if (airport) {
          if (state.airportId !== selected.value) {
            state.airportId = selected.value;
            var ap = airports.find(function (a) { return a.id === selected.value; });
            changeCity(state.airportDir === 'pickup' ? 'dest' : 'origin', ap.city);
          }
        } else {
          changeCity(role, selected.value);
        }
        state.openPanel = null;
        state.feedback = '';
        render();
        container.querySelector('[data-picker="' + role + '"] button').focus({ preventScroll: true });
      }
      button.addEventListener('click', function () { if (panel.hidden) open(); else close(true); });
      button.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); open(); }
      });
      input.addEventListener('input', filter);
      input.addEventListener('keydown', function (e) {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (results.length) highlight(e.key === 'ArrowDown' ? Math.min(active + 1, results.length - 1) :
            (active < 0 ? results.length - 1 : Math.max(0, active - 1)));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          select(active < 0 ? 0 : active);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          close(true);
        }
      });
      list.addEventListener('mousedown', function (e) {
        if (e.target.closest('[data-index]')) e.preventDefault();
      });
      list.addEventListener('click', function (e) {
        var option = e.target.closest('[data-index]');
        if (option) select(Number(option.dataset.index));
      });
      picker.addEventListener('focusout', function (e) {
        if (!picker.contains(e.relatedTarget)) close(false);
      });
    }

    function getOrderType() {
      if (state.tab === 'airport') {
        return state.airportDir === 'pickup' ? 'AIRPORT_PICKUP_DOMESTIC' : 'AIRPORT_DROPOFF_DOMESTIC';
      }
      if (state.tab === 'city') return 'CITY_TRIP';
      return state.charterType;
    }

    function renderAddressCol(roleKey, labelEn, labelCn, placeholderEn, placeholderCn, obj, separateCity) {
      var inputId = uid + '-' + roleKey;
      var listId = uid + '-' + roleKey + '-list';
      var addressCityPicker = separateCity ? '' : renderPicker(roleKey, obj.city, t(labelEn + ' city', labelCn + '城市'));
      var driverAddress = !isZh() && placeData.containsChinese(obj.address) ? obj.address : '';
      return (
        '<div class="bw-col">' +
          '<label class="bw-label" for="' + inputId + '">' + escHtml(t(labelEn, labelCn)) + '</label>' +
          '<div class="bw-underline-ctrl bw-address-ctrl">' +
            addressCityPicker +
            '<input id="' + inputId + '" class="bw-input" type="text" autocomplete="off" ' +
              'role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="' + listId + '" aria-required="true" ' +
              'data-addr-input="' + roleKey + '" ' +
              'value="' + escHtml(t(obj.nameEn || obj.address, obj.address) || '') + '" ' +
              'placeholder="' + escHtml(t(placeholderEn, placeholderCn)) + '" />' +
            '<ul class="bw-address-results" id="' + listId + '" role="listbox" hidden></ul>' +
            (onPhoto ? '<span class="bw-address-contact"></span>' : '') +
          '</div>' +
          '<small class="bw-search-status" role="status"></small>' +
          (driverAddress ? '<small class="bw-driver-address">Chinese address (for your driver) <span lang="zh-CN">' +
            escHtml(driverAddress) + '</span></small>' : '') +
        '</div>'
      );
    }

    function renderCalendarDrawer(targetKey) {
      var selectedDate = targetKey === 'rdate' ? state.returnDate : state.date;
      var minDateStr = bjPartsFromEpoch(earliestTime(targetKey === 'rdate')).date;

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
            'data-pick-date="' + ds + '" data-date-target="' + targetKey + '" aria-pressed="' + sel +
            '" aria-label="' + escHtml(formatDisplayDate(ds)) + '"' +
            (disabled ? ' disabled' : '') + '>' + day + '</button>'
        );
      }

      return (
        '<div class="bw-drawer bw-drawer--date" id="' + uid + '-date-time" role="dialog" aria-label="' + escHtml(t('Select date', '选择日期')) + '" tabindex="-1">' +
          '<div class="bw-cal">' +
            '<div class="bw-cal__head">' +
              '<button type="button" class="bw-cal__nav" data-cal-prev aria-label="' + escHtml(t('Previous month', '上个月')) + '">' + CHEVRON_SVG + '</button>' +
              '<span class="bw-cal__month" aria-live="polite">' + escHtml(monthLabel) + '</span>' +
              '<button type="button" class="bw-cal__nav" data-cal-next aria-label="' + escHtml(t('Next month', '下个月')) + '">' + CHEVRON_SVG + '</button>' +
            '</div>' +
            '<div class="bw-cal__grid">' + cells.join('') + '</div>' +
          '</div>' +
        '</div>'
      );
    }

    function earliestTime(isReturn) {
      return isReturn
        ? epochFromBj(state.date, state.time) + 15 * 60 * 1000
        : Date.now() + rules.minLeadHours * 3600 * 1000;
    }

    function renderTimeDrawer(targetKey) {
      var dateStr = targetKey === 'rtime' ? state.returnDate : state.date;
      var selectedTime = targetKey === 'rtime' ? state.returnTime : state.time;
      var minMs = earliestTime(targetKey === 'rtime');
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var pickupCity = state.origin.city;
      if (state.tab === 'airport' && state.airportDir === 'pickup') {
        var airport = airports.find(function (item) { return item.id === state.airportId; });
        if (airport) pickupCity = airport.city;
      }
      var timeCity = targetKey === 'rtime' ? state.dest.city : pickupCity;
      var times = [];
      for (var minutes = 0; minutes < 24 * 60; minutes += TIME_STEP_MINUTES) {
        times.push(pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60));
      }
      if (selectedTime && !times.includes(selectedTime)) {
        times.push(selectedTime);
        times.sort();
      }
      function isAvailable(ts) { return !dateStr || epochFromBj(dateStr, ts) >= minMs; }
      var tabStop = selectedTime && isAvailable(selectedTime) ? selectedTime : times.find(isAvailable);
      var slots = times.map(function (ts) {
        var disabled = !isAvailable(ts);
        var selected = ts === selectedTime;
        return '<button type="button" class="bw-time-slot' + (selected ? ' is-selected' : '') + '" ' +
          'data-pick-time="' + ts + '" data-time-target="' + targetKey + '" aria-pressed="' + selected +
          '" tabindex="' + (ts === tabStop ? '0' : '-1') + '"' + (disabled ? ' disabled' : '') +
          '>' + formatDisplayTime(ts, true) + '</button>';
      });
      return (
        '<div class="bw-drawer bw-drawer--time" id="' + uid + '-date-time" role="dialog" aria-label="' + escHtml(t('Select time', '选择时间')) + '" tabindex="-1">' +
          '<div class="bw-time-head">' +
            '<span>' + escHtml(timeZoneLabel(timeCity) + ' (GMT+8)') + '</span>' +
            '<span>' + escHtml(formatDisplayDate(dateStr)) + '</span>' +
          '</div>' +
          '<div class="bw-time-list">' + slots.join('') + '</div>' +
        '</div>'
      );
    }

    function updateGuide() {
      if (!onPhoto) return;
      var guide = container.querySelector('.bw-guide');
      if (!guide) return;
      if (state.guideField || state.openPanel) container.classList.remove('home-enter');
      var host = container.querySelector('.bw-form-host');
      if (!host.classList.contains('is-expanded') && !state.openPanel) {
        homeCollapsedHeight = host.offsetHeight;
        if (state.guideField && !homeStart) {
          homeStart = {
            form: host.firstElementChild.getBoundingClientRect(),
            tabs: host.previousElementSibling.getBoundingClientRect(),
            expanded: false
          };
        }
      }
      var context = state.guideField;
      guide.hidden = !context ||
        Boolean(container.querySelector('.bw-picker-panel:not([hidden]), .bw-address-results:not([hidden])'));
      if (!context) {
        guide.removeAttribute('data-guide-context');
        positionHomeForm();
        return;
      }

      var arrival = state.tab === 'airport' && state.airportDir === 'pickup';
      var intercity = state.tab === 'charter' && state.charterType === 'INTERCITY_TRIP';
      if (context === 'origin') {
        if (state.tab === 'airport') context = 'airportDropoff';
        else if (intercity) context = 'intercityOrigin';
        else if (state.tab === 'charter') context = 'charterOrigin';
      } else if (context === 'dest') {
        if (arrival) context = 'arrivalDest';
        else if (intercity) context = 'intercityDest';
      } else if (context === 'schedule') {
        if (arrival) context = 'arrivalSchedule';
        else if (intercity && state.direction === 'ROUND_TRIP') context = 'roundTripSchedule';
      }
      if (guide.dataset.guideContext === context) {
        positionHomeForm();
        return;
      }

      var [titleEn, titleZh, detailEn, detailZh] = GUIDE_COPY[context];
      var drawing = state.guideField === 'schedule'
        ? '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/>'
        : '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/>';
      guide.dataset.guideContext = context;
      guide.querySelector('.bw-guide__icon').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + drawing + '</svg>';
      guide.querySelector('.bw-guide__title').textContent = t(titleEn, titleZh);
      guide.querySelector('.bw-guide__detail').textContent = t(detailEn, detailZh);
      positionHomeForm();
    }

    function scheduleSlider() {
      if (sliderFrame !== null) return;
      sliderFrame = requestAnimationFrame(function () {
        sliderFrame = null;
        if (destroyed || !segment) return;

        measuredSegmentSize = { width: segment.offsetWidth, height: segment.offsetHeight };
        var positions = Array.from(segment.querySelectorAll('[data-tab]'), function (button) {
          return { tab: button.dataset.tab, x: button.offsetLeft - 5, width: button.offsetWidth };
        });
        var next = positions.find(function (position) { return position.tab === state.tab; });
        var previous = sliderPosition;
        if (previous && next.tab === previous.tab && next.x === previous.x && next.width === previous.width) return;

        var animate = previous && next.tab !== previous.tab && segmentSlider.animate &&
          !global.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (animate) {
          // Sample animation progress without reading styles or layout from the old segment.
          var progress = sliderAnimation && sliderAnimation.effect.getComputedTiming().progress;
          sliderStartX = progress == null ? previous.x : sliderStartX + (previous.x - sliderStartX) * progress;
        }
        if (sliderAnimation) {
          sliderAnimation.cancel();
          sliderAnimation = null;
        }
        segmentSlider.style.setProperty('--bw-slider-x', next.x + 'px');
        segmentSlider.style.setProperty('--bw-slider-width', next.width + 'px');
        sliderPosition = next;
        if (animate && sliderStartX !== next.x) {
          sliderAnimation = segmentSlider.animate([
            { transform: 'translateX(' + sliderStartX + 'px)' },
            { transform: 'translateX(' + next.x + 'px)' }
          ], { duration: 320, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
        }
      });
    }

    function observeSegment() {
      if (!global.ResizeObserver) return;
      if (!segmentResizeObserver) {
        segmentResizeObserver = new ResizeObserver(function (entries) {
          var entry = entries.find(function (item) { return item.target === segment; });
          if (!entry) return;
          var box = entry.borderBoxSize && entry.borderBoxSize[0];
          var size = box ? { width: box.inlineSize, height: box.blockSize } : entry.contentRect;
          var previous = observedSegmentSize;
          observedSegmentSize = size;
          if (previous && previous.width === size.width && previous.height === size.height) return;
          // The first delivery normally reports the geometry already measured by the frame.
          if (!previous && (!measuredSegmentSize || !box ||
            (Math.round(size.width) === measuredSegmentSize.width &&
              Math.round(size.height) === measuredSegmentSize.height))) return;
          scheduleSlider();
        });
      }
      segmentResizeObserver.disconnect();
      observedSegmentSize = null;
      measuredSegmentSize = null;
      segmentResizeObserver.observe(segment, { box: 'border-box' });
    }

    function render() {
      // Only the first home render enters. Leave controls in place throughout a pointer click.
      if (onPhoto && container.firstElementChild) container.classList.remove('home-enter');
      if (!ready || destroyed) return;
      var lastHost = onPhoto && container.querySelector('.bw-form-host');
      if (lastHost) {
        var wasExpanded = lastHost.classList.contains('is-expanded');
        if (!wasExpanded) homeCollapsedHeight = lastHost.offsetHeight;
        homeStart = {
          form: lastHost.firstElementChild.getBoundingClientRect(),
          tabs: lastHost.previousElementSibling.getBoundingClientRect(),
          expanded: wasExpanded
        };
      }
      var isIntercity = state.tab === 'charter' && state.charterType === 'INTERCITY_TRIP';
      var showDest = state.tab === 'city' || isIntercity;
      var isSingleLoc = state.tab === 'charter' && !isIntercity;
      var barClass = 'bw-glass-bar bw-glass-bar--light';
      var segClass = 'bw-jelly-seg bw-jelly-seg--light';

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
        var charterTypes = [
          ['HALF_DAY_CHARTER', t('Half-Day (4h)', '半日包车')],
          ['FULL_DAY_CHARTER', t('Full-Day (8h)', '全日包车')],
          ['INTERCITY_TRIP', t('Intercity', '跨城用车')]
        ];
        subBar =
          '<div class="bw-subrow">' +
            '<div class="bw-charter-buttons bw-pill-group" role="radiogroup" aria-label="' + escHtml(t('Charter type', '包车类型')) + '">' +
              charterTypes.map(function ([value, label]) {
                return '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (value === state.charterType) +
                  '" data-charter-type="' + value + '">' + escHtml(label) + '</button>';
              }).join('') + '</div>' +
            '<select class="bw-charter-select" aria-label="' + escHtml(t('Charter type', '包车类型')) + '">' +
              charterTypes.map(function ([value, label]) {
                return '<option value="' + value + '"' + (value === state.charterType ? ' selected' : '') + '>' + escHtml(label) + '</option>';
              }).join('') + '</select>' +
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
            '<label class="bw-label" for="' + uid + '-airport-picker">' + escHtml(t('Airport', '机场')) + '</label>' +
            '<div class="bw-underline-ctrl">' +
              renderPicker('airport', state.airportId, t('Airport', '机场')) +
            '</div>' +
          '</div>';
        var otherCol = state.airportDir === 'pickup'
          ? renderAddressCol('dest', 'Drop-off location', '下车地点', 'Hotel, office, address…', '酒店、写字楼或地址…', state.dest)
          : renderAddressCol('origin', 'Pickup location', '上车地点', 'Hotel, office, address…', '酒店、写字楼或地址…', state.origin);
        locCols = state.airportDir === 'pickup' ? (airportCol + otherCol) : (otherCol + airportCol);
      } else {
        if (isSingleLoc) {
          locCols = '<div class="bw-col"><label class="bw-label" for="' + uid + '-origin-picker">' +
            escHtml(t('Pickup city', '上车城市')) + '</label><div class="bw-underline-ctrl">' +
            renderPicker('origin', state.origin.city, t('Pickup city', '上车城市')) + '</div></div>';
        }
        locCols += renderAddressCol('origin', 'Pickup location', '上车地点', 'Address, hotel, station…', '酒店、机场或地址…', state.origin, isSingleLoc);
        if (showDest) {
          locCols += renderAddressCol('dest', 'Drop-off location', '下车地点', 'Destination address…', '目的地详细地址…', state.dest);
        }
      }

      var timeLabel = (state.tab === 'airport' && state.airportDir === 'pickup')
        ? t('Arrival time', '落地时间')
        : t('Pickup time', '用车时间');

      function dateTimeColumn(label, panel, value, leg) {
        var active = state.openPanel === panel ||
          (leg && state.openPanel === (panel === 'rdate' ? 'rtime' : 'time'));
        return '<div class="bw-col">' +
          '<span class="bw-label" id="' + uid + '-' + panel + '-label">' + escHtml(label) + '</span>' +
          '<div class="bw-underline-ctrl' + (active ? ' is-open' : '') + '">' +
            '<button type="button" id="' + uid + '-' + panel + '" class="bw-trigger' + (leg ? ' bw-leg-time' : '') +
              '" data-open-panel="' + panel + '" aria-expanded="' + active + '" aria-haspopup="dialog" aria-labelledby="' +
              uid + '-' + panel + '-label ' + uid + '-' + panel + '"' +
              (active ? ' aria-controls="' + uid + '-date-time"' : '') + '>' + value + '</button>' +
            CHEVRON_SVG +
          '</div>' +
        '</div>';
      }
      var roundTrip = isIntercity && state.direction === 'ROUND_TRIP';
      var dateCol = roundTrip
        ? dateTimeColumn(t('Outbound', '去程'), 'date', legTimeHtml(state.date, state.time), true)
        : dateTimeColumn(t('Date', '日期'), 'date', onPhoto && !state.date
          ? '<span data-empty-value>' + escHtml(formatDisplayDate(state.date)) + '</span>'
          : escHtml(formatDisplayDate(state.date)));
      var timeCol = roundTrip
        ? dateTimeColumn(t('Return', '返程'), 'rdate', legTimeHtml(state.returnDate, state.returnTime), true)
        : dateTimeColumn(timeLabel, 'time', escHtml(formatDisplayTime(state.time)));

      var drawerHtml = '';
      if (state.openPanel === 'date' || state.openPanel === 'rdate') drawerHtml = renderCalendarDrawer(state.openPanel);
      else if (state.openPanel === 'time' || state.openPanel === 'rtime') drawerHtml = renderTimeDrawer(state.openPanel);

      var fbHtml = state.feedback
        ? '<div class="bw-feedback bw-feedback--' + escHtml(state.feedbackType || 'hint') + '" aria-live="polite">' + escHtml(state.feedback) + '</div>'
        : '<div class="bw-feedback" aria-live="polite"></div>';

      var quoteChat = quoteChannel();
      var chatLabel = t('Get a quote on WhatsApp', '通过微信客服询价');
      activeDirectory = null;
      container.innerHTML =
        '<div class="bw-root">' +
          '<div class="bw-seg-wrap">' +
            '<div class="' + segClass + '" role="radiogroup" aria-label="' + escHtml(t('Booking type', '预订类型')) + '">' +

              '<span class="bw-jelly-slider" aria-hidden="true"></span>' +

              '<button type="button" class="bw-jelly-btn" role="radio" aria-checked="' + (state.tab === 'airport') + '" data-tab="airport">' + escHtml(t('Airport', '接送机')) + '</button>' +
              '<button type="button" class="bw-jelly-btn" role="radio" aria-checked="' + (state.tab === 'city') + '" data-tab="city">' + escHtml(t('City', '市内用车')) + '</button>' +
              '<button type="button" class="bw-jelly-btn" role="radio" aria-checked="' + (state.tab === 'charter') + '" data-tab="charter">' + escHtml(t('Charter', '包车·跨城')) + '</button>' +
            '</div>' +
          '</div>' +
          (onPhoto ? '<div class="bw-form-host">' : '') +
          '<form class="' + barClass + '" novalidate>' +
            (onPhoto ? '<span class="bw-rim-light" aria-hidden="true"></span>' : '') +
            (subBar || '<div class="bw-subrow" aria-hidden="true"></div>') +
            '<div class="bw-row">' +
              locCols +
              dateCol +
              timeCol +
              (onPhoto ? '<div class="bw-guide" hidden>' +
                '<span class="bw-guide__icon" aria-hidden="true"></span>' +
                '<p class="bw-guide__title"></p><p class="bw-guide__detail"></p></div>' : '') +
              drawerHtml +
              '<div class="bw-submit-col">' +
                '<button type="submit" class="ly-btn ly-btn--primary bw-submit-btn">' +
                  escHtml(options.submitLabel || t('View options', '选择车型')) +
                '</button>' +
              '</div>' +
            '</div>' +
            fbHtml +
          '</form>' +
          (onPhoto ? '</div>' : '') +
          '<p class="home-hero__subcaption bw-help-line' + (onPhoto ? '' : ' bw-help-line--light') + '">' +
            '<a class="bw-quote-action" data-bw-quote target="_blank" rel="noopener noreferrer" title="' + escHtml(chatLabel) + '" aria-label="' + escHtml(chatLabel) + '" href="' + escHtml(quoteChat.url) + '">' +
              global.LyctBookingConcierge.chatIcon(quoteChat) + escHtml(t('Ask for a quote', '微信询价')) + '</a>' +
            (typeof options.onSubmit !== 'function' ? '<a class="bw-trips-action" href="/trip.html" title="' + escHtml(t('My trips', '我的行程')) + '">' +
              global.LyctBookingConcierge.icon('trips') + escHtml(t('My trips', '我的行程')) + '</a>' : '') + '</p>' +
        '</div>';

      container.setAttribute('aria-busy', 'false');

      segment = container.querySelector('.bw-jelly-seg');
      var sliderPlaceholder = segment.querySelector('.bw-jelly-slider');
      // Keep the running animation when the form markup is replaced.
      if (segmentSlider) sliderPlaceholder.replaceWith(segmentSlider);
      else segmentSlider = sliderPlaceholder;
      scheduleSlider();
      observeSegment();

      bindEvents();
      updateGuide();
      if (state.openPanel) repositionChoices();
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
      var city = cityChoice(item.city);
      state[role] = {
        address: item.address || item.name || '',
        nameEn: item.nameEn || (!placeData.containsChinese(item.name) ? item.name : '') || '',
        city: city ? city.value : state[role].city,
        lat: typeof item.lat === 'number' ? item.lat : null,
        lng: typeof item.lng === 'number' ? item.lng : null,
        fromSuggestion: true,
      };
      state.openPanel = null;
      state.guideField = '';

      state.feedback = '';
      render();
    }

    function panelTrigger(panel) {
      return container.querySelector('[data-open-panel="' + panel + '"]') ||
        container.querySelector('[data-open-panel="' + (panel === 'rtime' ? 'rdate' : 'date') + '"]');
    }

    function focusDrawer() {
      var drawer = container.querySelector('.bw-drawer');
      if (!drawer) return;
      var list = drawer.querySelector('.bw-time-list');
      var choice = list
        ? list.querySelector('[tabindex="0"]')
        : drawer.querySelector('.is-selected:not(:disabled)') ||
          drawer.querySelector('[data-pick-date]:not(:disabled)') || drawer.querySelector('[data-cal-next]');
      (choice || drawer).focus({ preventScroll: true });
      if (list && choice) {
        list.scrollTop = choice.offsetTop - (list.clientHeight - choice.offsetHeight) / 2 + 12;
      }
      var form = drawer.closest('.bw-form-host.is-expanded .bw-glass-bar');
      if (!form) drawer.scrollIntoView({ block: 'nearest' });
    }

    function bindEvents() {
      var tabBtns = Array.prototype.slice.call(container.querySelectorAll('[data-tab]'));
      tabBtns.forEach(function (btn, idx) {
        btn.addEventListener('click', function () {
          var next = btn.getAttribute('data-tab');
          if (next === state.tab) return;
          state.tab = next;
          preferredVehicle = null;
          state.guideField = '';
          state.openPanel = null;
          state.feedback = '';
          render();
        });
        btn.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            var dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
            var target = tabBtns[(idx + dir + tabBtns.length) % tabBtns.length];
            state.tab = target.getAttribute('data-tab');
            preferredVehicle = null;
            state.guideField = '';
            state.openPanel = null;
            render();
            var focused = container.querySelector('[data-tab="' + state.tab + '"]');
            if (focused) focused.focus();
          }
        });
      });

      container.querySelectorAll('[data-airport-dir]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var next = btn.getAttribute('data-airport-dir');
          if (next === state.airportDir) return;
          if (next === 'dropoff') state.origin = Object.assign({}, state.dest);
          else state.dest = Object.assign({}, state.origin);
          state.airportDir = next;
          state.guideField = '';
          state.openPanel = null;
          render();
        });
      });
      function chooseCharterType(value) {
        state.charterType = value;
        state.guideField = '';
        if (value !== 'INTERCITY_TRIP') state.direction = 'ONE_WAY';
        state.openPanel = null;
        render();
      }
      container.querySelectorAll('[data-charter-type]').forEach(function (btn) {
        btn.addEventListener('click', function () { chooseCharterType(btn.dataset.charterType); });
      });
      var charterSelect = container.querySelector('.bw-charter-select');
      if (charterSelect) charterSelect.addEventListener('change', function () { chooseCharterType(charterSelect.value); });
      container.querySelectorAll('[data-trip-dir]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.direction = btn.getAttribute('data-trip-dir');
          state.guideField = '';
          state.openPanel = null;
          render();
        });
      });

      container.querySelectorAll('[data-picker]').forEach(bindPicker);

      // Open/close calendar & time drawers
      container.querySelectorAll('[data-open-panel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          timeEdited = true;
          var p = btn.getAttribute('data-open-panel');
          state.openPanel = btn.getAttribute('aria-expanded') === 'true' ? null : p;
          if (onPhoto) state.guideField = state.openPanel ? 'schedule' : '';
          if (p === 'date' || p === 'rdate') {
            var ds = p === 'rdate' && state.returnDate >= state.date ? state.returnDate : state.date;
            if (ds) {
              var parts = ds.split('-').map(Number);
              if (parts.length === 3) { state.calYear = parts[0]; state.calMonth = parts[1] - 1; }
            }
          }
          render();
          if (state.openPanel) focusDrawer();
          else panelTrigger(p).focus({ preventScroll: true });
        });
      });

      var prevM = container.querySelector('[data-cal-prev]');
      var nextM = container.querySelector('[data-cal-next]');
      if (prevM) prevM.addEventListener('click', function () {
        state.calMonth -= 1;
        if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
        render();
        container.querySelector('[data-cal-prev]').focus({ preventScroll: true });
      });
      if (nextM) nextM.addEventListener('click', function () {
        state.calMonth += 1;
        if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
        render();
        container.querySelector('[data-cal-next]').focus({ preventScroll: true });
      });

      container.querySelectorAll('[data-pick-date]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var ds = btn.getAttribute('data-pick-date');
          var target = btn.getAttribute('data-date-target');
          if (target === 'rdate') {
            returnEdited = true;
            state.returnDate = ds;
            if (epochFromBj(ds, state.returnTime) <= epochFromBj(state.date, state.time)) state.returnTime = '';
            state.openPanel = 'rtime';
          } else {
            state.date = ds;
            suggestReturn();
            state.openPanel = 'time';
            updateSoftLeadHint();
          }
          render();
          focusDrawer();
        });
      });

      var timeList = container.querySelector('.bw-time-list');
      if (timeList) timeList.addEventListener('keydown', function (e) {
        var choices = Array.from(timeList.querySelectorAll('[data-pick-time]:not(:disabled)'));
        var index = choices.indexOf(e.target);
        if (index < 0) return;
        var next;
        if (e.key === 'ArrowDown') next = Math.min(index + 1, choices.length - 1);
        else if (e.key === 'ArrowUp') next = Math.max(index - 1, 0);
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = choices.length - 1;
        else return;
        e.preventDefault();
        choices[index].tabIndex = -1;
        choices[next].tabIndex = 0;
        choices[next].focus({ preventScroll: true });
        scrollInside(timeList, choices[next]);
      });

      container.querySelectorAll('[data-pick-time]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var ts = btn.getAttribute('data-pick-time');
          var target = btn.getAttribute('data-time-target');
          if (target === 'rtime') state.returnTime = ts;
          else {
            state.time = ts;
            suggestReturn();
            updateSoftLeadHint();
          }
          state.openPanel = null;
          state.guideField = '';
          render();
          panelTrigger(target).focus({ preventScroll: true });
        });
      });

      container.querySelectorAll('[data-addr-input]').forEach(function (input) {
        var role = input.dataset.addrInput;
        var list = input.parentElement.querySelector('.bw-address-results');
        var items = [];
        var active = -1;
        function revealAddressGuide() {
          if (!onPhoto || restoringAddressFocus || state.guideField === role) return;
          if (state.openPanel) closeDrawer(false);
          state.guideField = role;
          updateGuide();
        }
        if (onPhoto) {
          input.addEventListener('focus', function () {
            if (!pointerDown) revealAddressGuide();
          });
          input.addEventListener('click', revealAddressGuide);
        }
        function close() {
          list.hidden = true;
          input.setAttribute('aria-expanded', 'false');
          input.removeAttribute('aria-activedescendant');
          active = -1;
          updateGuide();
        }
        function select(index) {
          if (!items[index]) return;
          pickSuggestion(role, items[index]);
          restoringAddressFocus = true;
          container.querySelector('[data-addr-input="' + role + '"]').focus({ preventScroll: true });
          restoringAddressFocus = false;
        }
        var column = input.parentElement.parentElement;
        var status = column.querySelector('.bw-search-status');
        var queryInput, composing = false;
        function queueSuggestions(event) {
          revealAddressGuide();
          var q = input.value.trim();
          var inComposition = composing || event.isComposing;
          if (event.type === 'input' && !inComposition && q === queryInput) return;
          queryInput = inComposition ? null : q;
          Object.assign(state[role], { address: input.value, nameEn: '', lat: null, lng: null, fromSuggestion: false });
          var previousDriver = column.querySelector('.bw-driver-address');
          if (previousDriver) previousDriver.remove();
          close();
          items = [];
          status.textContent = '';
          clearTimeout(suggestTimer);
          if (suggestController) suggestController.abort();
          if (q.length < 2 || inComposition || !global.LyctBookingApi) return;
          var imeCommit = event.type === 'compositionend' || event.inputType === 'insertCompositionText';
          var latinQuery = /\p{Script=Latin}/u.test(q) && !placeData.containsChinese(q);

          var selectedCity = state[role].city;
          var city = cityChoice(selectedCity);
          var station = railwayStationQuery(q, city);
          var cacheKey = JSON.stringify([selectedCity, q]);
          var cached = suggestionCache.get(cacheKey) || {};
          var local = isZh() ? [] : placeData.landmarks(q, selectedCity);
          var fast = cached.fast || [];
          var supplement = cached.supplement || [];
          var searchHongKong = isHongKong(selectedCity);
          var outstanding = Number(!cached.fast) + Number(searchHongKong && !cached.supplement);
          var throttled = false;
          suggestController = new AbortController();
          var signal = suggestController.signal;

          function isCurrent() {
            return !signal.aborted && document.activeElement === input &&
              input.value.trim() === q && state[role].city === selectedCity;
          }

          function showPlaces() {
            var primary = placeData.merge(local, fast).slice(0, 6);
            var sorted = placeData.merge(primary, supplement);
            if (!isZh() && active < 0) {
              var officialIndex = sorted.findIndex(function (place, index) {
                return index >= primary.length && placeData.matchesQuery(place, q);
              });
              if (officialIndex >= 0) {
                var official = sorted.splice(officialIndex, 1)[0];
                sorted.splice(Math.max(local.length, Math.min(3, primary.length)), 0, official);
              }
            }
            if (active >= 0) sorted = placeData.merge(items, sorted);
            items = sorted.slice(0, 12);
            status.textContent = '';
            if (throttled) status.textContent = t('Too many searches, please wait a moment', '搜索过于频繁，请稍等片刻');
            if (!items.length) {
              if (!outstanding && !throttled && !isZh()) {
                status.append(document.createTextNode("Can't find it? Paste the Chinese address from your hotel booking, or "));
                var link = document.createElement('a');
                link.href = quoteChannel().url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = 'ask our concierge on WhatsApp';
                status.append(link, '.');
              }
              return;
            }
            var scrollTop = list.scrollTop;
            list.innerHTML = items.map(function (item, i) {
              var placeCity = cityChoice(item.city) || city;
              var prefix = placeCity ? t(placeCity.en, placeCity.zh) : t('Selected service area', '所选服务区域');
              var label = t(item.nameEn || item.name, item.name) || item.address;
              var subtitle = isZh() ? [prefix, item.address].filter(Boolean).join(' · ') :
                [placeData.districtLabel(item), prefix].filter(Boolean).join(', ');
              return '<li id="' + list.id + '-' + i + '" role="option" data-index="' + i + '" aria-selected="' +
                (i === active) + '">' + '<strong' + (placeData.containsChinese(label) ? ' lang="zh-CN"' : '') + '>' +
                escHtml(label) + '</strong><small>' + escHtml(subtitle) + '</small></li>';
            }).join('');
            list.hidden = false;
            updateGuide();
            list.scrollTop = scrollTop;
            positionChoices(list, input);
            input.setAttribute('aria-expanded', 'true');
          }

          function remember(field, places) {
            if (!suggestionCache.has(cacheKey) && suggestionCache.size >= 50) {
              suggestionCache.delete(suggestionCache.keys().next().value);
            }
            cached[field] = places;
            suggestionCache.set(cacheKey, cached);
          }

          function getResults(field, search) {
            search.then(function (data) {
              if (!isCurrent()) return;
              var places = data && Array.isArray(data.places) ? data.places : [];
              if (field === 'fast') {
                var exact = station && places.find(function (place) {
                  return place.name === station.keyword && cityChoice(place.city) === city;
                });
                fast = exact ? [Object.assign({}, exact, { nameEn: station.label })]
                  .concat(places.filter(function (place) { return place !== exact; })) : places;
              } else {
                supplement = places;
              }
              remember(field, field === 'fast' ? fast : supplement);
            }).catch(function (err) {
              if (err.status === 429) throttled = true;
            }).then(function () {
              if (!isCurrent()) return;
              outstanding -= 1;
              showPlaces();
            });
          }

          showPlaces();
          if (!isZh() && !local.length) {
            placeDataReady.then(function () {
              if (!isCurrent()) return;
              local = placeData.landmarks(q, selectedCity);
              if (local.length) showPlaces();
            });
          }
          if (!outstanding) return;
          suggestTimer = setTimeout(function () {
            if (!isCurrent()) return;
            if (!cached.fast) {
              getResults('fast', global.LyctBookingApi.suggest(station ? station.keyword : q, selectedCity, signal, city && city.en));
            }
            if (searchHongKong && !cached.supplement) {
              getResults('supplement', global.LyctBookingApi.suggestHongKong(q, selectedCity, signal));
            }
          }, !imeCommit && latinQuery ? 150 : 300);
        }
        input.addEventListener('input', queueSuggestions);
        input.addEventListener('compositionstart', function () { composing = true; });
        input.addEventListener('compositionend', function (event) {
          composing = false;
          queueSuggestions(event);
        });
        input.addEventListener('blur', function () {
          queryInput = null;
          close();
        });
        input.addEventListener('keydown', function (e) {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Escape') {
            if (!list.hidden) e.preventDefault();
            if (suggestController) suggestController.abort();
            close();
            return;
          }
          if (list.hidden) return;
          if (e.key === 'Enter' && active >= 0) { e.preventDefault(); select(active); return; }
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          active = e.key === 'ArrowDown' ? (active + 1) % items.length :
            (active < 0 ? items.length - 1 : (active + items.length - 1) % items.length);
          Array.from(list.children).forEach(function (li, i) { li.setAttribute('aria-selected', String(i === active)); });
          input.setAttribute('aria-activedescendant', list.children[active].id);
          scrollInside(list, list.children[active]);
        });
        list.addEventListener('mousedown', function (e) { e.preventDefault(); });
        list.addEventListener('click', function (e) {
          var item = e.target.closest('[data-index]');
          if (item) select(Number(item.dataset.index));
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
      state.openPanel = null;
      state.guideField = '';
      state.feedback = '';
      state.feedbackType = '';

      var orderType = getOrderType();
      var isIntercity = orderType === 'INTERCITY_TRIP';
      var originObj, destObj = null;
      function addressPoint(point, city) {
        var result = {
          address: (point.address || '').trim(),
          city: point.city || city || '',
          lat: point.lat,
          lng: point.lng,
        };
        if (point.nameEn) result.nameEn = point.nameEn;
        return result;
      }

      if (state.tab === 'airport') {
        var ap = airports.find(function (a) { return a.id === state.airportId; });
        if (!ap) return showError(t('Please select an airport.', '请选择机场。'));
        var apPoint = {
          address: ap.nameZh,
          nameEn: ap.nameEn,
          city: ap.city,
          lat: typeof ap.lat === 'number' ? ap.lat : null,
          lng: typeof ap.lng === 'number' ? ap.lng : null,
        };
        if (state.airportDir === 'pickup') {
          originObj = apPoint;
          destObj = addressPoint(state.dest, ap.city);
          if (!destObj.address) return showError(t('Please enter your drop-off address.', '请填写下车地点。'));
        } else {
          originObj = addressPoint(state.origin, ap.city);
          destObj = apPoint;
          if (!originObj.address) return showError(t('Please enter your pickup address.', '请填写上车地点。'));
        }
      } else {
        originObj = addressPoint(state.origin, '');
        if (!originObj.address) return showError(t('Please enter a pickup location.', '请填写上车地点。'));
        if (!originObj.city) return showError(t('Please select a city.', '请选择城市。'));
        if (isIntercity && (originObj.lat == null || originObj.lng == null)) {
          return showError(t('Select a suggested pickup for online pricing, or ask our concierge for a quote below.', '在线估价需选择联想的上车地点。找不到可直接点「人工询价」。'));
        }
        if (state.tab === 'city' || isIntercity) {
          destObj = addressPoint(state.dest, '');
          if (!destObj.address) return showError(t('Please enter a drop-off location.', '请填写下车地点。'));
          if (!destObj.city) return showError(t('Please select a destination city.', '请选择目的地城市。'));
          if (isIntercity && (destObj.lat == null || destObj.lng == null)) {
            return showError(t('Select a suggested drop-off for online pricing, or ask our concierge for a quote below.', '在线估价需选择联想的下车地点。找不到可直接点「人工询价」。'));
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
        preferredVehicle: preferredVehicle,
      };

      var tabStorageAvailable = true;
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
          sessionStorage.removeItem('lyct-booking-progress');
        }
      } catch (_) {
        tabStorageAvailable = false;
      }

      if (typeof options.onSubmit === 'function') {
        options.onSubmit(draft);
        return;
      }

      var mock = global.LyctBookingApi && global.LyctBookingApi.getMockMode();
      var next = '/booking.html' + (mock ? '?mock=' + encodeURIComponent(mock) : '');
      if (tabStorageAvailable) {
        global.location.assign(next);
      } else {
        // A one-use, same-origin handoff. The booking entry clears it before loading analytics.
        global.history.pushState({ bookingDraft: draft }, '', next);
        global.location.reload();
      }
    }

    function closeDrawer(restoreFocus) {
      var panel = state.openPanel;
      state.openPanel = null;
      state.guideField = '';
      var drawer = container.querySelector('.bw-drawer');
      if (drawer) drawer.remove();
      var trigger = panel && panelTrigger(panel);
      if (trigger) {
        trigger.setAttribute('aria-expanded', 'false');
        trigger.removeAttribute('aria-controls');
        trigger.parentElement.classList.remove('is-open');
        if (restoreFocus) trigger.focus({ preventScroll: true });
      }
      updateGuide();
      repositionChoices();
    }

    function releasePointer() {
      if (!pointerDown) return;
      pointerDown = false;
      clearTimeout(pointerReleaseTimer);
      if (pausedLayout && homeLayout === pausedLayout) {
        pausedLayout.animation.play();
        if (pausedLayout.tabAnimation) pausedLayout.tabAnimation.play();
      }
      pausedLayout = null;
      global.requestAnimationFrame(function () {
        if (!destroyed && !pointerDown) repositionChoices();
      });
    }

    function markPointer(e) {
      if (e.type === 'pointerdown') {
        clearTimeout(pointerReleaseTimer);
        pointerDown = true;
        if (homeLayout && homeLayout.animation && homeLayout.animation.playState === 'running') {
          pausedLayout = homeLayout;
          pausedLayout.animation.pause();
          if (pausedLayout.tabAnimation) pausedLayout.tabAnimation.pause();
        }
      } else if (e.type === 'pointerup') {
        // Touch can focus the input well after pointerup and before the synthesized
        // click. Keep the form still until that click has a target.
        var clickDelay = e.pointerType === 'touch' ? 350 : 0;
        pointerReleaseTimer = setTimeout(releasePointer, clickDelay);
      } else {
        releasePointer();
      }
    }

    function dismissDrawer(e) {
      if (e.type === 'focusin' && pointerDown) return;
      if (!state.openPanel && !state.guideField) return;
      if (e.type === 'keydown') {
        if (e.key !== 'Escape' || e.isComposing) return;
      } else if (e.composedPath().includes(container) &&
          e.target.closest(e.type === 'focusin' && !state.openPanel
            ? '[data-addr-input], .bw-picker-panel, .bw-address-results, .bw-address-contact'
            : '.bw-drawer, [data-open-panel], [data-addr-input], .bw-picker-panel, .bw-address-results, .bw-address-contact, .bw-submit-btn')) {
        return;
      }
      if (state.guideField && suggestController) suggestController.abort();
      closeDrawer(e.type === 'keydown');
    }
    container.ownerDocument.addEventListener('click', dismissDrawer);
    container.ownerDocument.addEventListener('keydown', dismissDrawer);
    if (onPhoto) {
      container.ownerDocument.addEventListener('pointerdown', markPointer, true);
      container.ownerDocument.addEventListener('pointerup', markPointer, true);
      container.ownerDocument.addEventListener('click', markPointer, true);
      container.ownerDocument.addEventListener('keydown', markPointer, true);
      container.ownerDocument.addEventListener('pointercancel', markPointer, true);
      container.ownerDocument.addEventListener('focusin', dismissDrawer);
    }
    global.addEventListener('resize', scheduleViewportLayout);
    if (onPhoto) global.addEventListener('scroll', scheduleViewportLayout, { passive: true });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', scheduleViewportLayout);
      if (onPhoto) global.visualViewport.addEventListener('scroll', scheduleViewportLayout);
    }

    var mo = new MutationObserver(function () { render(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

    container.setAttribute('aria-busy', 'true');
    return { rerender: render, destroy: function () {
      destroyed = true;
      mo.disconnect();
      if (segmentResizeObserver) segmentResizeObserver.disconnect();
      if (sliderFrame !== null) global.cancelAnimationFrame(sliderFrame);
      if (sliderAnimation) sliderAnimation.cancel();
      clearTimeout(suggestTimer);
      if (viewportFrame) global.cancelAnimationFrame(viewportFrame);
      if (suggestController) suggestController.abort();
      container.ownerDocument.removeEventListener('click', dismissDrawer);
      container.ownerDocument.removeEventListener('keydown', dismissDrawer);
      if (onPhoto) {
        clearTimeout(pointerReleaseTimer);
        container.ownerDocument.removeEventListener('pointerdown', markPointer, true);
        container.ownerDocument.removeEventListener('pointerup', markPointer, true);
        container.ownerDocument.removeEventListener('click', markPointer, true);
        container.ownerDocument.removeEventListener('keydown', markPointer, true);
        container.ownerDocument.removeEventListener('pointercancel', markPointer, true);
        container.ownerDocument.removeEventListener('focusin', dismissDrawer);
      }
      if (homeLayout && homeLayout.animation) homeLayout.animation.cancel();
      if (homeLayout && homeLayout.tabAnimation) homeLayout.tabAnimation.cancel();
      global.removeEventListener('resize', scheduleViewportLayout);
      if (onPhoto) global.removeEventListener('scroll', scheduleViewportLayout);
      if (global.visualViewport) {
        global.visualViewport.removeEventListener('resize', scheduleViewportLayout);
        if (onPhoto) global.visualViewport.removeEventListener('scroll', scheduleViewportLayout);
      }

    } };
  }

  global.LyctBookingWidget = {
    mount: mount,
    formatJourneyTime: formatJourneyTime,
    isHongKong: isHongKong,
    cityDirectory: function () {
      return Promise.all([loadAirports(), loadCities()]).then(function (res) { return cityDirectory(res[0], res[1]); });
    },
    DRAFT_KEY: DRAFT_KEY,
  };
})(window);
