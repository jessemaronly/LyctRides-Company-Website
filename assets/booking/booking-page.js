/**
 * Lyctrides Booking Page Controller (assets/booking/booking-page.js)
 * Implements W2 §3 & Spec §4.2–4.5:
 * - Top summary bar with inline Modify (reuses LyctBookingWidget)
 * - Left 8-col vehicle selection with skeleton, retry, expandable fee breakdown
 * - Right 4-col sticky summary + passenger/booker form (explicit booker: null when SELF)
 * - Form token fetched immediately on page load; 400 FORM_TOKEN_INVALID auto-refetches
 *   and waits >= 3000ms before retrying once with the same clientRequestId
 * - Bidirectional 409 PRICE_CHANGED confirmation dialog
 * - In-place #confirmed success state persisted in sessionStorage + LyctTracking.reportBookingSubmit
 */
(function (global) {
  'use strict';

  var DRAFT_KEY = 'lyct-booking-draft';
  var REQ_ID_KEY = 'lyct-booking-req-id';
  var REQ_TRIP_KEY = 'lyct-booking-req-trip';
  var PROGRESS_KEY = 'lyct-booking-progress';
  var PROGRESS_MAX_AGE = 30 * 60 * 1000;
  var RESUMABLE_FIELDS = [
    'bookingFor', 'flightScope', 'bookerName', 'bookerDial', 'bookerIso', 'bookerExact', 'bookerPhone', 'bookerEmail',
    'passengerName', 'passengerDial', 'passengerIso', 'passengerExact', 'passengerPhone', 'passengerEmail',
    'passengerCount', 'luggageCount', 'flightNo', 'nameOnSign', 'note'
  ];
  var CONFIRMED_KEY = 'lyct-booking-confirmed';
  var USED_REQUEST_KEY = 'lyct-booking-used-request';

  // Drafts from the former nine-option select stored a calling code without a region.
  var LEGACY_DIAL_REGIONS = { '+86':'CN', '+852':'HK', '+853':'MO', '+886':'TW',
    '+1':'US', '+44':'GB', '+65':'SG', '+81':'JP', '+82':'KR' };

  var ORDER_TYPE_LABELS = {
    AIRPORT_PICKUP_DOMESTIC: ['Airport Pickup (Domestic)', '国内接机'],
    AIRPORT_PICKUP_INTL: ['Airport Pickup (International)', '国际接机'],
    AIRPORT_DROPOFF_DOMESTIC: ['Airport Drop-off (Domestic)', '国内送机'],
    AIRPORT_DROPOFF_INTL: ['Airport Drop-off (International)', '国际送机'],
    CITY_TRIP: ['City Ride', '市内用车'],
    HALF_DAY_CHARTER: ['Half-Day Charter', '半日包车'],
    FULL_DAY_CHARTER: ['Full-Day Charter', '全日包车'],
    INTERCITY_TRIP: ['Intercity Ride', '跨城用车'],
  };

  function isZh() {
    return (document.documentElement.lang || 'en').toLowerCase().indexOf('zh') === 0;
  }
  function t(en, cn) { return isZh() ? cn : en; }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function uuidv4() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID().toLowerCase();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function tripKey(draft) {
    var trip = [draft.orderType, draft.useTime, draft.origin.city, draft.origin.address,
      draft.dest && draft.dest.city, draft.dest && draft.dest.address, draft.direction, draft.returnTime];
    if (validCharterHours(draft.charterHours)) trip.push(draft.charterHours);
    return JSON.stringify(trip);
  }

  function validCharterHours(hours) {
    return Number.isInteger(hours) && hours >= 4 && hours <= 24;
  }

  function charterHoursText(hours) {
    return t(hours + ' hours', hours + ' 小时');
  }

  function serviceName(orderType, charterHours) {
    if (validCharterHours(charterHours)) return t('Hourly charter', '按时包车') + ' · ' + charterHoursText(charterHours);
    var label = ORDER_TYPE_LABELS[orderType];
    return label ? t(label[0], label[1]) : orderType;
  }

  function requestIdFor(draft, fresh) {
    try {
      var id = sessionStorage.getItem(REQ_ID_KEY);
      var bound = JSON.parse(sessionStorage.getItem(REQ_TRIP_KEY) || 'null');
      var trip = tripKey(draft);
      if (fresh || !id || (bound && bound.id === id && bound.trip !== trip)) id = uuidv4();
      sessionStorage.setItem(REQ_ID_KEY, id);
      sessionStorage.setItem(REQ_TRIP_KEY, JSON.stringify({ id: id, trip: trip }));
      return id;
    } catch (_) {
      return uuidv4();
    }
  }

  var toE164 = global.LyctPhonePicker.toE164;

  function displayPhone(dial, raw, exact) {
    var number = toE164(dial, raw, exact);
    if (!/^\+861[3-9]\d{9}$/.test(number)) return raw;
    return (dial === '+86' ? '' : '+86 ') + number.slice(3).replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3');
  }

  function isValidE164(val) {
    if (val.startsWith('+86')) return /^\+86(?:1[3-9]\d{9}|10\d{7,8}|[2-9]\d{8,10})$/.test(val);
    return /^\+[1-9]\d{6,14}$/.test(val);
  }

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  function phoneError(dial, number) {
    if (number.startsWith('+86') || (!number.startsWith('+') && dial === '+86')) return t('Enter an 11-digit mobile number or a landline with area code.', '请输入 11 位手机号，或含区号的固话。');
    return t('Enter a valid phone number.', '请输入有效的手机号。');
  }

  function loadDraft() {
    var stored = global.LyctBookingEntryDraft;
    delete global.LyctBookingEntryDraft;
    if (!stored) {
      try { stored = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) {}
    }
    if (stored && stored.orderType && stored.useTime && stored.origin) {
      return stored;
    }
    if (!new URLSearchParams(location.search).has('mock') || !global.LyctBookingApi.getMockMode()) return null;
    // Sample route for direct visits in the simulator.
    try {
      var savedSample = JSON.parse(sessionStorage.getItem('lyct-booking-preview-sample') || 'null');
      if (savedSample && (global.location.hash === '#confirmed' ||
          Date.parse(savedSample.useTime) > Date.now() + 2 * 3600 * 1000)) return savedSample;
    } catch (_) {}
    var ms = Math.ceil((Date.now() + 4 * 3600 * 1000) / (15 * 60 * 1000)) * (15 * 60 * 1000);
    var bj = new Date(ms + 8 * 3600 * 1000);
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var iso = bj.getUTCFullYear() + '-' + pad(bj.getUTCMonth() + 1) + '-' + pad(bj.getUTCDate()) + 'T' + pad(bj.getUTCHours()) + ':' + pad(bj.getUTCMinutes()) + ':00+08:00';
    var sample = {
      orderType: 'AIRPORT_PICKUP_DOMESTIC',
      airportId: 'CAN',
      useTime: iso,
      origin: { address: t('Guangzhou Baiyun International Airport', '广州白云国际机场'), city: '广州', lat: 23.3924, lng: 113.2988 },
      dest: { address: t('Four Seasons Hotel Guangzhou', '广州四季酒店'), city: '广州', lat: 23.1185, lng: 113.3212 },
      direction: 'ONE_WAY',
      returnTime: null,
    };
    try { sessionStorage.setItem('lyct-booking-preview-sample', JSON.stringify(sample)); } catch (_) {}
    return sample;
  }

  function formatBjDisplay(iso, city) {
    return global.LyctBookingWidget.formatJourneyTime(iso, city) || '—';
  }

  function paymentMessage(hasEmail) {
    return hasEmail
      ? t("No payment is due now. After your trip, our concierge will email you a payment link.",
        '现在无需付款。行程结束后，客服会通过邮件发送付款链接。')
      : t("No payment is due now. After your trip, our concierge will email you a payment link. We’ll contact you to confirm your email address.",
        '现在无需付款。行程结束后，客服会发送付款链接，并会先联系您确认接收链接的邮箱。');
  }

  // Seat groups, transparent vehicles and stage lighting from the client mini program.
  var STAGE = {
    COMFORT_SEDAN: ['han-l', 5, '#AFC0D2', 'BYD Han', '比亚迪汉'],
    ELITE_SEDAN_5: ['e-class', 5, '#B8B4AC', 'Mercedes-Benz E-Class', '奔驰 E 级'],
    LUXURY_SEDAN_5: ['s-class', 5, '#E0C48A', 'Mercedes-Benz S-Class', '奔驰 S 级'],
    BUSINESS_MPV_7: ['gl8', 7, '#D8BE9C', 'Buick GL8', '别克 GL8'],
    GREEN_MPV_7: ['zeekr009', 7, '#8FB79C', 'Zeekr 009', '极氪 009'],
    PREMIUM_MPV_7: ['v-class', 7, '#C9A47E', 'Mercedes-Benz V-Class', '奔驰 V 级'],
    LUXURY_MPV_7: ['alphard-autohome', 7, '#E3C68C', 'Toyota Alphard', '丰田埃尔法'],
    EXECUTIVE_BUS_19: ['coaster', 19, '#8FA8B5', 'Toyota Coaster', '丰田柯斯达']
  };
  var STAGE_ORDER = Object.values(STAGE);
  STAGE.EXECUTIVE_MPV_7 = STAGE.PREMIUM_MPV_7;
  STAGE.MINIBUS_19 = STAGE.EXECUTIVE_BUS_19;
  function stageRank(vehicle) {
    var rank = STAGE_ORDER.indexOf(STAGE[vehicle.vehicleType]);
    return rank < 0 ? STAGE_ORDER.length : rank;
  }
  function seatGroup(vehicle) {
    return STAGE[vehicle.vehicleType] ? STAGE[vehicle.vehicleType][1] : 0;
  }
  var STAGE_SIZES = '(min-width:1200px) 561px, (min-width:1024px) calc(61.67vw - 179.4px), ' +
    '(min-width:768px) min(620px, 100vw - 162px), (min-width:640px) min(620px, 100vw - 138px), calc(100vw - 130px)';
  var STAGE_WIDTHS = [480, 960, 1600, 2400];
  function stageSrcset(slug, image) {
    var base = '/assets/fleet/2026-12/' + slug + '-';
    var scale = (global.visualViewport && global.visualViewport.scale) || 1;
    var pixels = image ? Math.min(2400, image.getBoundingClientRect().width * scale * (global.devicePixelRatio || 1)) : 0;
    return STAGE_WIDTHS.filter(function (width) { return width >= pixels; })
      .map(function (width) { return base + width + '.webp ' + width + 'w'; }).join(', ');
  }
  function vehiclePicture(slug, model, previousImage) {
    return '<picture><source type="image/webp" srcset="' + stageSrcset(slug, previousImage) + '" sizes="' + STAGE_SIZES + '">' +
      '<img class="bk-stage-car" width="960" height="576" draggable="false" src="/assets/fleet/2026-12/' + slug + '-960.png" alt="' + esc(model) + '"></picture>';
  }

  function countIcon(key) {
    var shape = key === 'passengerCount'
      ? '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'
      : '<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M9 20v1m6-1v1"/>';
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' + shape + '</svg>';
  }

  function capacityIndicator(key, count, label) {
    return '<span class="bk-info-chip" role="img" aria-label="' + esc(label) + '">' + countIcon(key) + esc(count) + '</span>';
  }

  function init() {
    var root = document.getElementById('booking-app');
    if (!root) return;

    var draft = loadDraft();
    if (!draft) {
      if (global.location.hash === '#confirmed') {
        global.location.replace('/trip.html');
        return;
      }
      root.replaceChildren(document.getElementById('bk-entry-template').content.cloneNode(true));
      global.LyctBookingWidget.mount(root.querySelector('[data-bk-entry-widget]'));
      return;
    }
    var initialPhone = global.LyctPhonePicker.getDefault(isZh());
    var state = {
      draft: draft,
      loading: true,
      quoteError: null,
      minLeadHours: 2,
      estimatedKm: null,
      vehicles: [],
      supportsTripView: false,
      borderCrossingId: null,
      hkmoCharterPricingActive: false,
      selectedType: null,

      modifyOpen: false,
      formToken: '',
      clientRequestId: requestIdFor(draft, false),
      submitting: false,
      requestAlreadyUsed: false,
      submitError: null,
      priceModal: null, // { status, total }
      confirmed: null,
      form: {
        bookingFor: 'SELF',
        flightScope: 'DOMESTIC', // DOMESTIC | INTL (airport only)
        bookerName: '',
        bookerDial: initialPhone.dial,
        bookerIso: initialPhone.iso,
        bookerPhone: '',
        bookerEmail: '',
        passengerName: '',
        passengerDial: initialPhone.dial,
        passengerIso: initialPhone.iso,
        passengerPhone: '',
        passengerEmail: '',
        passengerCount: 2,
        luggageCount: 2,
        flightNo: '',
        nameOnSign: '',
        note: '',
        consentTerms: false,
        consentPrivacy: false,
        hpField: '',
      },
    };

    if (state.draft.orderType && state.draft.orderType.indexOf('_INTL') !== -1) {
      state.form.flightScope = 'INTL';
    }
    // A refreshed quote is authoritative. Remember the choice, never a cached price.
    var preferredType = draft.preferredVehicle || null;
    var restoredForm = false;
    var phoneChoiceTouched = {};
    function saveProgress() {
      var fields = {};
      RESUMABLE_FIELDS.forEach(function (key) { fields[key] = state.form[key]; });
      try {
        sessionStorage.setItem(PROGRESS_KEY, JSON.stringify({
          requestId: state.clientRequestId, expires: Date.now() + PROGRESS_MAX_AGE,
          vehicle: preferredType, form: fields
        }));
      } catch (_) {}
    }
    try {
      state.requestAlreadyUsed = sessionStorage.getItem(USED_REQUEST_KEY) === state.clientRequestId;
      var progress = JSON.parse(sessionStorage.getItem(PROGRESS_KEY) || 'null');
      if (progress && progress.requestId === state.clientRequestId && progress.expires > Date.now() && progress.form) {
        RESUMABLE_FIELDS.forEach(function (key) {
          var value = progress.form[key];
          if (typeof value === 'string' || typeof value === 'number') state.form[key] = value;
        });
        ['bookerDial','passengerDial'].forEach(function (key) {
          if (state.form[key] === 'international') state.form[key] = '+86';
          var isoKey = key.replace('Dial', 'Iso');
          if (!progress.form[isoKey]) state.form[isoKey] = LEGACY_DIAL_REGIONS[state.form[key]] || '';
        });
        restoredForm = true;
        preferredType = progress.vehicle || preferredType;
      } else {
        sessionStorage.removeItem(PROGRESS_KEY);
      }
    } catch (_) {}

    // A direct revisit should also recover the receipt for the active request.
    try {
      var savedConf = JSON.parse(sessionStorage.getItem(CONFIRMED_KEY) || 'null');
      if (savedConf && savedConf.bookingNo && (savedConf.requestId ? savedConf.requestId === state.clientRequestId :
        savedConf.useTime === draft.useTime && savedConf.originAddress === draft.origin.address &&
        (savedConf.destAddress || '') === (draft.dest ? draft.dest.address : ''))) {
        state.confirmed = savedConf;
        state.loading = false;
      }
    } catch (_) {}
    if (state.confirmed && global.location.hash !== '#confirmed') {
      global.history.replaceState(null, '', global.location.pathname + global.location.search + '#confirmed');
    }
    if (!state.confirmed && global.location.hash === '#confirmed') {
      global.location.replace('/trip.html');
      return;
    }

    if (!restoredForm && !state.confirmed && !state.requestAlreadyUsed) {
      global.LyctPhonePicker.loadDefault(isZh()).then(function (region) {
        if (region === initialPhone || state.submitting || state.confirmed) return;
        var changed = false;
        ['booker', 'passenger'].forEach(function (person) {
          if (phoneChoiceTouched[person] || state.form[person + 'Phone']) return;
          state.form[person + 'Iso'] = region.iso;
          state.form[person + 'Dial'] = region.dial;
          changed = true;
        });
        if (changed) render();
      }).catch(function () {});
    }

    // Fetch form token immediately on page entry and track readiness (Codex P1-2)
    var MIN_TOKEN_AGE_MS = 3100;
    var tokenReceivedAt = 0;
    var tokenPromise = null;
    var quoteSeq = 0;
    var formObserver = null;
    var editor = null;

    function fetchToken() {
      state.formToken = '';
      tokenReceivedAt = 0;
      tokenPromise = global.LyctBookingApi.formToken()
        .then(function (r) {
          state.formToken = (r && r.token) || '';
          tokenReceivedAt = state.formToken ? Date.now() : 0;
          return state.formToken;
        })
        .catch(function () {
          state.formToken = '';
          tokenReceivedAt = 0;
          return '';
        });
      return tokenPromise;
    }
    if (!state.confirmed && !state.requestAlreadyUsed) fetchToken();

    function currentToken() {
      return (tokenPromise || fetchToken()).then(function (tok) {
        if (!tok) return fetchToken();
        return tok;
      });
    }

    function ensureTokenReady() {
      return currentToken().then(function (tok) {
        if (!tok) return '';
        var waitMs = Math.max(0, MIN_TOKEN_AGE_MS - (Date.now() - tokenReceivedAt));
        if (waitMs <= 0) return tok;
        return new Promise(function (resolve) {
          setTimeout(function () { resolve(state.formToken); }, waitMs);
        });
      });
    }

    function effectiveOrderType() {
      var ot = state.draft.orderType || 'CITY_TRIP';
      if (ot.indexOf('AIRPORT_PICKUP_') === 0) {
        return state.form.flightScope === 'INTL' ? 'AIRPORT_PICKUP_INTL' : 'AIRPORT_PICKUP_DOMESTIC';
      }
      if (ot.indexOf('AIRPORT_DROPOFF_') === 0) {
        return state.form.flightScope === 'INTL' ? 'AIRPORT_DROPOFF_INTL' : 'AIRPORT_DROPOFF_DOMESTIC';
      }
      return ot;
    }

    function isAirport() {
      return effectiveOrderType().indexOf('AIRPORT_') === 0;
    }

    function isPickup() {
      return effectiveOrderType().indexOf('AIRPORT_PICKUP_') === 0;
    }

    function selectedVehicle() {
      return state.vehicles.find(function (v) { return v.vehicleType === state.selectedType; }) || null;
    }

    var cities = new Map();
    var places = global.LyctBookingPlaces;
    global.LyctBookingWidget.cityDirectory().then(function (directory) {
      cities = directory;
      var compactRoute = root.querySelector('.bk-summary__route');
      if (compactRoute) compactRoute.textContent = routeText();
      refreshConciergeLinks();
    });
    places.load().then(function () {
      var border = root.querySelector('[data-bk-border]');
      if (border) border.innerHTML = borderDetails(selectedVehicle());
    });

    function cityLabel(city) {
      var item = city && (cities.get(city) || cities.get(places.cityKey(city)) ||
        Array.from(cities.values()).find(function (entry) { return places.cityKey(entry.value) === places.cityKey(city); }));
      return item ? t(item.en, item.zh) : '';
    }

    function pointDisplay(point, role) {
      var fallback = role === 'origin' ? 'Pickup location' : 'Drop-off location';
      return places.display(point, cityLabel(point.city) || fallback, isZh());
    }

    function routeText() {
      return [pointDisplay(state.draft.origin, 'origin').label,
        state.draft.dest && pointDisplay(state.draft.dest, 'dest').label].filter(Boolean).join(' → ');
    }

    function driverAddressHtml(point) {
      var detail = places.display(point, '', isZh());
      return detail.driverAddress ? '<small class="bk-driver-address">Chinese address (for your driver) <span lang="zh-CN">' +
        esc(detail.driverAddress) + '</span></small>' : '';
    }

    function receiptPlace(label, point, role) {
      if (!point.address) return '';
      return '<div><dt>' + esc(label) + '</dt><dd>' +
        esc(pointDisplay(point, role).label) + driverAddressHtml(point) + '</dd></div>';
    }

    function crossesBorder() {
      if (state.borderCrossingId) return true;
      var aliases = { hongkong: '香港', macau: '澳门', macao: '澳门' };
      var originKey = places.cityKey(state.draft.origin.city);
      var destKey = state.draft.dest && places.cityKey(state.draft.dest.city);
      var origin = aliases[originKey] || originKey;
      var dest = aliases[destKey] || destKey;
      return Boolean(origin && dest && origin !== dest &&
        [origin, dest].some(function (city) { return city === '香港' || city === '澳门'; }));
    }

    function borderDetails(vehicle) {
      var originCity = state.draft.origin.city;
      var destCity = state.draft.dest && state.draft.dest.city;
      var isHongKong = global.LyctBookingWidget.isHongKong;
      var hkToMainland = destCity && isHongKong(originCity) !== isHongKong(destCity) &&
        ![originCity, destCity].some(function (city) { return places.cityKey(city) === '澳门'; });
      if (!vehicle || !vehicle.borderNote || !hkToMainland) return '';
      var cross = places.borderInfo(state.borderCrossingId, isZh());
      if (!cross) {
        return chatLink('class="bk-border-help"', t('Ask our concierge about the border crossing', '向客服咨询过关安排'));
      }
      return '<section class="bk-detail-section"><details><summary>' + esc(t('Border crossing', '跨境过关')) + '</summary><dl>' +
        '<dt>' + esc(t('Port', '口岸')) + '</dt><dd>' + esc(cross.port) + '</dd>' +
        '<dt>' + esc(t('Documents', '证件')) + '</dt><dd>' + esc(cross.documents) + '</dd>' +
        '<dt>' + esc(t('Estimated crossing time', '预计过关时间')) + '</dt><dd>' + esc(cross.duration) + '</dd>' +
        '<dt>' + esc(t('Border inspection', '查验方式')) + '</dt><dd>' + esc(cross.inspection) + '</dd></dl></details></section>';
    }

    function refreshConciergeLinks() {
      root.querySelectorAll('[data-bk-chat], [data-fare-chat]').forEach(function (link) {
        link.href = global.LyctBookingConcierge.chat(conciergeContext()).url;
      });
    }

    function conciergeContext() {
      var c = state.confirmed;
      var v = selectedVehicle();
      var returnTime = c ? c.returnTime : state.draft.returnTime;
      return {
        service: c ? serviceName(c.orderType, c.charterHours) : serviceName(effectiveOrderType(),
          state.hkmoCharterPricingActive ? charterHours(v) : null),
        pickup: formatBjDisplay(c ? c.useTime : state.draft.useTime, c ? c.originCity : state.draft.origin.city),
        returnAt: returnTime ? formatBjDisplay(returnTime, c ? c.destCity : state.draft.dest && state.draft.dest.city) : '',
        originCity: cityLabel(c ? c.originCity : state.draft.origin.city),
        destCity: cityLabel(c ? c.destCity : state.draft.dest && state.draft.dest.city),
        vehicle: c ? c.vehicleName : v && v.name,
        passengers: c ? c.passengerCount : state.form.passengerCount,
        bags: c ? c.luggageCount : state.form.luggageCount,
        ref: c ? c.bookingNo : ''
      };
    }

    var fx = global.LyctBookingFx;
    var referenceRates = fx.read();

    function fxLabel(total) {
      var trip = state.confirmed;
      var origin = trip ? trip.originCity : state.draft.origin.city;
      var dest = trip ? trip.destCity : state.draft.dest && state.draft.dest.city;
      var inHongKong = global.LyctBookingWidget.isHongKong(origin) || global.LyctBookingWidget.isHongKong(dest);
      var estimate = fx.estimate(referenceRates, total, inHongKong);
      return [estimate, t('Charged in CNY', '以人民币结算')].filter(Boolean).join(' · ');
    }

    function fxHtml(total, currency) {
      if (typeof total !== 'number' || (currency && currency !== 'CNY')) return '';
      return '<small class="bk-fx-estimate" data-fx-cny="' + esc(total) + '">' + esc(fxLabel(total)) + '</small>';
    }

    function refreshRates() {
      fx.load().then(function (rates) {
        referenceRates = rates;
        root.querySelectorAll('[data-fx-cny]').forEach(function (element) {
          element.textContent = fxLabel(Number(element.dataset.fxCny));
        });
      });
    }

    function summaryFare(vehicle) {
      if (!vehicle) return '—';
      if (vehicle.status === 'ok' && vehicle.total != null) return esc(global.LyctBookingFees.formatCurrency(vehicle.total, vehicle.currency));
      return chatLink('data-fare-chat', t('Ask for a quote', '微信询价'), t('Get a quote on WhatsApp', '通过微信客服询价'));
    }

    function chatLink(attributes, label, title, context) {
      var service = global.LyctBookingConcierge;
      var channel = service.chat(context || conciergeContext());
      return '<a ' + attributes + ' target="_blank" rel="noopener noreferrer" href="' + esc(channel.url) +
        '" title="' + esc(title || label) + '">' + service.chatIcon(channel) + esc(label) + '</a>';
    }

    function callLink() {
      var channels = global.LyctBookingConcierge;
      return '<a href="' + channels.tel + '">' + global.LyctBookingConcierge.icon('phone') + esc(channels.phone) + '</a>';
    }
    function conciergeActions(showPhone) {
      var otherLabel = esc(t('Phone, email or copy trip summary', '电话、邮件或复制行程摘要'));
      return '<div class="bk-concierge-actions">' + chatLink('data-bk-chat', t('Message on WhatsApp', '微信联系客服')) +
        (showPhone ? callLink() : '') + '<button type="button" class="bk-icon-button" data-bk-concierge aria-label="' + otherLabel + '" title="' + otherLabel + '" aria-haspopup="dialog">' + global.LyctBookingConcierge.icon('more') + '</button></div>';
    }

    root.addEventListener('click', function (event) {
      var button = event.target.closest('[data-bk-concierge]');
      if (button) global.LyctBookingConcierge.open(conciergeContext(), button);
      var match = event.target.closest('[data-fit-vehicle]');
      if (match) selectVehicle(match.dataset.fitVehicle, '#bk-pax');
    });

    function quotePoint(point) {
      return { city: point.city, address: point.address, lat: point.lat, lng: point.lng };
    }

    function charterHours(vehicle) {
      if (vehicle && validCharterHours(vehicle.charterHours)) return vehicle.charterHours;
      if (validCharterHours(state.draft.charterHours)) return state.draft.charterHours;
      return state.draft.orderType === 'FULL_DAY_CHARTER' ? 8 : 4;
    }

    function charterHoursControl(vehicle) {
      if (!state.hkmoCharterPricingActive) return '';
      var chosen = charterHours(vehicle);
      var options = Array.from({ length: 21 }, function (_, index) {
        var hours = index + 4;
        return '<option value="' + hours + '"' + (hours === chosen ? ' selected' : '') + '>' + esc(charterHoursText(hours)) + '</option>';
      }).join('');
      return '<div class="ly-field" style="max-width:240px;margin:0 0 16px;">' +
        '<label class="ly-field__label" for="bk-charter-hours">' + esc(t('Charter duration', '包车时长')) + '</label>' +
        '<select class="ly-field__select" id="bk-charter-hours">' + options + '</select></div>';
    }

    function loadQuote() {
      var seq = ++quoteSeq;
      // Codex P2-4: clear stale vehicles/selection while re-quoting so failed/in-flight quote cannot submit old price
      state.loading = true;
      state.quoteError = null;
      state.submitError = null;
      state.vehicles = [];
      state.selectedType = null;
      state.borderCrossingId = null;
      render();
      var payload = {
        orderType: effectiveOrderType(),
        useTime: state.draft.useTime,
        origin: quotePoint(state.draft.origin),
        dest: state.draft.dest ? quotePoint(state.draft.dest) : undefined,
        direction: state.draft.direction || 'ONE_WAY',
        returnTime: state.draft.returnTime || null,
        lang: isZh() ? 'cn' : 'en',
      };
      if ((payload.orderType === 'HALF_DAY_CHARTER' || payload.orderType === 'FULL_DAY_CHARTER') &&
          validCharterHours(state.draft.charterHours)) payload.charterHours = state.draft.charterHours;
      function requestWithToken(token) {
        if (!token) throw new Error('Unable to obtain a quote token');
        return global.LyctBookingApi.quote(Object.assign({}, payload, { formToken: token }));
      }
      currentToken().then(requestWithToken)
        .catch(function (err) {
          if (seq !== quoteSeq || err.code !== 'FORM_TOKEN_INVALID') throw err;
          return fetchToken().then(requestWithToken);
        })
        .then(function (res) {
          if (seq !== quoteSeq) return; // Discard stale response
          state.loading = false;
          state.minLeadHours = (res && res.minLeadHours) || 2;
          state.estimatedKm = res ? res.estimatedKm : null;
          state.vehicles = (res && Array.isArray(res.vehicles)) ? res.vehicles.slice().sort(function (a, b) {
            return stageRank(a) - stageRank(b);
          }) : [];
          state.hkmoCharterPricingActive = state.vehicles.some(function (vehicle) {
            return vehicle.hkmoCharterPricingActive === true;
          });
          state.supportsTripView = res && res.supportsTripView === true;
          state.borderCrossingId = res && res.borderCrossingId;
          if (preferredType && state.vehicles.some(function (v) { return v.vehicleType === preferredType; })) {
            state.selectedType = preferredType;
          } else {
            state.selectedType = state.vehicles[0] ? state.vehicles[0].vehicleType : null;
          }
          if (state.selectedType) preferredType = state.selectedType;
          render();
        })
        .catch(function (err) {
          if (seq !== quoteSeq) return; // Discard stale error
          state.loading = false;
          state.vehicles = [];
          state.selectedType = null;
          if (err && err.code === 'LEAD_TIME') {
            var hrs = (err.payload && err.payload.minLeadHours) || state.minLeadHours;
            state.quoteError = {
              code: 'LEAD_TIME',
              msg: t('Pickup time must be at least ' + hrs + ' hours from now.', '用车时间至少需提前 ' + hrs + ' 小时。'),
            };
          } else {
            state.quoteError = {
              code: 'UNAVAILABLE',
              msg: t('Unable to retrieve pricing right now. Please try again or call our concierge.', '暂时无法获取价格，请重试或联系客服。'),
            };
          }
          render();
        });
    }

    function homeUrl() {
      var mock = global.LyctBookingApi.getMockMode();
      return (isZh() ? '/zh-cn/' : '/') + (mock ? '?mock=' + encodeURIComponent(mock) : '');
    }

    function renderConfirmed() {
      var c = state.confirmed;
      var lang = isZh() ? 'cn' : 'en';
      var untilPickup = Date.parse(c.useTime) - Date.now();
      var urgent = untilPickup > 0 && untilPickup <= 4 * 3600000;
      var priceText = c.total != null
        ? global.LyctBookingFees.formatCurrency(c.total, c.currency || 'CNY')
        : t('Awaiting a quote', '待客服报价');
      var shortLead = global.LyctBookingFees.shortLeadText(c, lang);
      var feeNote = global.LyctBookingFees.feeNoteText(c, lang);

      root.innerHTML =
        '<div class="bk-confirmed ly-card">' +
          '<div class="bk-confirmed__badge" aria-hidden="true">' +
            '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' +
          '</div>' +
          '<p class="bk-kicker">' + esc(t('REQUEST RECEIVED', '预约已提交')) + '</p>' +
          '<h1 class="ly-h1" style="color:var(--lyct-navy);margin:0 0 12px;">' + esc(t('Thank you. Your request is with our concierge.', '感谢您的预约，客服将尽快与您确认。')) + '</h1>' +
          '<p class="bk-confirmed__lead">' + esc(t('Our concierge will contact you by phone shortly to confirm your itinerary.', '客服将尽快通过电话联系您确认行程。')) + '</p>' +
          (shortLead ? '<p class="bk-confirmed__lead">' + esc(shortLead) + '</p>' : '') +
          '<p class="bk-confirmed__lead">' + esc(paymentMessage(c.hasBookingEmail)) + '</p>' +
          (urgent ? '<p class="bk-confirmed__lead">' + esc(t('If you haven’t heard from us within 15 minutes, call ', '如 15 分钟内未接到客服电话，请致电 ')) +
            callLink() + esc(t(' or contact us on ', ' 或通过')) +
            chatLink('data-bk-chat', t('WhatsApp', '微信客服')) + t('.', '联系我们。') + '</p>' : '') +
          '<dl class="bk-confirmed__summary">' +
            '<div><dt>' + esc(t('Booking Ref', '预约编号')) + '</dt><dd class="bk-mono">' + esc(c.bookingNo) + '</dd></div>' +
            '<div><dt>' + esc(t('Service Type', '用车类型')) + '</dt><dd>' + esc(serviceName(c.orderType, c.charterHours)) + '</dd></div>' +
            '<div><dt>' + esc(t('Pickup Time', '用车时间')) + '</dt><dd>' + esc(formatBjDisplay(c.useTime, c.originCity)) + '</dd></div>' +
            (c.returnTime ? '<div><dt>' + esc(t('Return pickup', '返程用车时间')) + '</dt><dd>' + esc(formatBjDisplay(c.returnTime, c.destCity)) + '</dd></div>' : '') +
            receiptPlace(t('Pickup location', '上车地点'), {
              address: c.originAddress, city: c.originCity, nameEn: c.originNameEn
            }, 'origin') +
            receiptPlace(t('Drop-off location', '下车地点'), {
              address: c.destAddress, city: c.destCity, nameEn: c.destNameEn
            }, 'dest') +
            '<div><dt>' + esc(t('Vehicle', '所选车型')) + '</dt><dd>' + esc(c.vehicleName) + '</dd></div>' +
            '<div><dt>' + esc(t('Estimated Fare', '预估价格')) + '</dt><dd class="bk-price-num">' + esc(priceText) + fxHtml(c.total, c.currency) + '</dd></div>' +
          '</dl>' +
          (feeNote ? '<p class="bk-confirmed__lead">' + esc(feeNote) + '</p>' : '') +
          '<div class="bk-confirmed__actions">' +
            (global.LyctTripLinks.valid(c.viewToken) ? '<a href="' + global.LyctTripLinks.url(c.viewToken) +
              '" class="ly-btn ly-btn--primary">' + global.LyctBookingConcierge.icon('trips') + esc(t('View my trip', '查看我的行程')) + '</a>' : '') +
            '<button type="button" class="ly-btn ly-btn--primary" data-bk-another>' + esc(t('Book another ride', '再订一程')) + '</button>' +
            '<a href="' + homeUrl() + '" class="bk-icon-button" aria-label="' + esc(t('Back to home', '返回首页')) + '" title="' + esc(t('Back to home', '返回首页')) + '">' + global.LyctBookingConcierge.icon('back') + '</a>' +
          '</div>' +
          '<div class="bk-confirmed__contacts">' +
            '<p class="bk-confirmed__contacts-title">' + esc(t('24/7 Bilingual Concierge', '24 小时双语礼宾支持')) + '</p>' +
            conciergeActions() +
          '</div>' +
        '</div>';

      var anotherBtn = root.querySelector('[data-bk-another]');
      if (global.LyctTripLinks.valid(c.viewToken)) {
        anotherBtn.before(global.LyctTripLinks.shareButton(c.viewToken, isZh(), 'bk-icon-button'));
        anotherBtn.className = 'ly-btn ly-btn--secondary';
      }
      if (anotherBtn) {
        anotherBtn.addEventListener('click', function () {
          try { sessionStorage.removeItem(CONFIRMED_KEY); } catch (_) {}
          global.location.assign(homeUrl());
        });
      }
    }

    function renderVehicleShowcase() {
      if (state.loading) {
        return '<div class="bk-showroom bk-loading" role="status"><div class="bk-skel-track"></div>' +
          '<div class="bk-skel-stage"></div><p>' + esc(t('Finding vehicles for your ride…', '正在查询可选车型…')) + '</p></div>';
      }
      if (state.quoteError) {
        return (
          '<div class="bk-glass-panel" role="alert">' +
            '<p style="color:var(--lyct-error);font-weight:500;margin:0 0 12px;">' + esc(state.quoteError.msg) + '</p>' +
            '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">' +
              conciergeActions(true) +
              '<button type="button" class="ly-btn ly-btn--secondary ly-btn--sm" data-bk-retry>' + esc(t('Retry', '重试')) + '</button>' +
            '</div>' +
          '</div>'
        );
      }
      if (!state.vehicles.length) {
        return '<div class="bk-glass-panel"><p>' + esc(t('No online quote for this ride. Ask our concierge about availability.', '当前行程暂无在线报价，请联系客服查询车辆。')) + '</p>' + conciergeActions() + '</div>';
      }

      var lang = isZh() ? 'cn' : 'en';
      var v = selectedVehicle() || state.vehicles[0];
      var isPending = v.status !== 'ok' || v.total == null;
      var shortLead = global.LyctBookingFees.shortLeadText(v, lang);
      var stagePriceHtml = isPending
        ? '<span class="bk-stage-price-val bk-stage-price-manual">' + esc(t('Manual quote', '需人工报价')) + '</span>'
        : '<span class="bk-stage-price-lbl">' + esc(t('Estimated', '预估价')) + '</span>' +
          '<span class="bk-stage-price-val">' + esc(global.LyctBookingFees.formatCurrency(v.total, v.currency)) + '</span>';

      var stage = STAGE[v.vehicleType];
      var model = stage ? t(stage[3], stage[4]) : v.model;
      var groups = Array.from(new Set(state.vehicles.map(seatGroup)));
      var tiers = state.vehicles.filter(function (item) { return seatGroup(item) === seatGroup(v); });
      var lensHtml = groups.length > 1 ? '<div class="bk-lens-track" role="group" aria-label="' + esc(t('Vehicle size', '车型座位数')) + '">' +
        groups.map(function (seats) {
          var first = state.vehicles.find(function (item) { return seatGroup(item) === seats; });
          return '<button type="button" class="bk-lens-btn" aria-pressed="' + (seats === seatGroup(v)) +
            '" data-seat-group="' + seats + '" data-vehicle-select="' + esc(first.vehicleType) + '">' +
            esc(seats ? t(seats + ' seats', seats + ' 座') : t('Other', '其他')) + '</button>';
        }).join('') + '</div>' : '';

      var arrowsHtml = state.vehicles.length > 1 ? (
        '<button type="button" class="bk-stage-nav bk-stage-nav--prev" data-stage-nav="-1" aria-label="' + esc(t('Previous vehicle', '上一车型')) + '">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>' +
        '</button>' +
        '<button type="button" class="bk-stage-nav bk-stage-nav--next" data-stage-nav="1" aria-label="' + esc(t('Next vehicle', '下一车型')) + '">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>' +
        '</button>'
      ) : '';

      var tierPicker = '<div class="bk-tier-picker" role="group" aria-label="' +
        esc(t('Service class', '车型等级')) + '">' + tiers.map(function (item) {
          var name = item.name.replace(/^\d+\s*(?:座|[- ]seats?)\s*/i, '').replace(/\s*\(\d+-Seat\)$/i, '');
          return '<button type="button" ' + (tiers.length === 1 ? 'disabled ' : '') + 'data-vehicle-select="' + esc(item.vehicleType) + '" aria-pressed="' +
            (v.vehicleType === item.vehicleType) + '">' + esc(name) + '</button>';
        }).join('') + '</div>';

      var showroomHtml =
        '<div class="bk-showroom" style="--stage-tone:' + (stage ? stage[2] : 'var(--lyct-paper)') + '">' +
          '<div class="bk-color-veil" aria-hidden="true"></div>' +
          lensHtml +
          '<div class="bk-stage" role="region" tabindex="0" aria-label="' + esc(t('Vehicle gallery', '车型展台')) + '" data-stage-key="' + esc(v.vehicleType) + '">' +
            '<div class="bk-stage-car-wrap">' +
              (stage ? vehiclePicture(stage[0], model, root.querySelector('.bk-stage-car')) :
                '<span>' + esc(v.model || v.name) + '</span>') +
            '</div>' +
            arrowsHtml +
          '</div>' +
          tierPicker +
          '<div class="bk-stage-meta">' +
            '<h2 class="bk-stage-title">' + esc(v.name) + '</h2>' +
            (model ? '<p class="bk-stage-model">' + esc(model + (stage ? t(' or similar', ' 或同级') : '')) + '</p>' : '') +
            '<div class="bk-stage-chips">' +
              capacityIndicator('passengerCount', v.maxPassengers, t('Up to ' + v.maxPassengers + ' passengers', '最多 ' + v.maxPassengers + ' 位乘客')) +
              capacityIndicator('luggageCount', v.maxLuggage, t('Up to ' + v.maxLuggage + ' bags', '最多 ' + v.maxLuggage + ' 件行李')) +
            '</div>' +
            '<div class="bk-stage-price-row">' + stagePriceHtml + '</div>' +
            (isPending ? '' : fxHtml(v.total, v.currency)) +
            (isPending ? conciergeActions() : '') +
          '</div>' +
        '</div>';

      // 2. What's Included (Blacklane image_7.png)
      var includedHtml =
        '<section class="bk-detail-section"><details><summary>' + esc(t("What's included", '服务包含')) + '</summary>' +
          '<div class="bk-included-grid">' +
            '<div class="bk-included-item"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><span>' + esc(t('Bilingual executive chauffeur', '双语礼宾管家全程服务')) + '</span></div>' +
            '<div class="bk-included-item"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span>' + esc(t('Real-time flight & traffic tracking', '实时航班与路况追踪')) + '</span></div>' +
            '<div class="bk-included-item"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="7" width="16" height="14" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg><span>' + esc(t('Assistance with luggage', '全程行李协助搬运')) + '</span></div>' +
            '<div class="bk-included-item"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>' + esc(t('24/7 LyctAI dispatch oversight', '24/7 调度中心与 LyctAI 护航')) + '</span></div>' +
            '<div class="bk-included-item"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/></svg><span>' + esc(t('Complimentary water & chargers', '车内饮用水与多接口充电线')) + '</span></div>' +
            '<div class="bk-included-item"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>' + esc(t('Concierge confirms your booking', '客服确认后安排')) + '</span></div>' +
          '</div>' +
        '</details></section>';

      // 3. Price Breakdown with Dotted Leaders (Blacklane image_8.png)
      var lines = (v && Array.isArray(v.feeLines)) ? v.feeLines.map(function (ln) {
        var priceLine = ln;
        if (!isZh() && ln.param && ln.param.type === 'route') {
          priceLine = Object.assign({}, ln, { param: Object.assign({}, ln.param, {
            origin: cityLabel(ln.param.origin) || pointDisplay(state.draft.origin, 'origin').label,
            dest: cityLabel(ln.param.dest) || (state.draft.dest && pointDisplay(state.draft.dest, 'dest').label)
          }) });
        }
        var info = global.LyctBookingFees.formatLineLabel(priceLine, lang);
        return (
          '<div class="bk-breakdown-row">' +
            '<span>' + esc(info.title) + (info.detail ? ' <span style="color:var(--lyct-muted);font-size:13px;">(' + esc(info.detail) + ')</span>' : '') + '</span>' +
            '<span class="bk-breakdown-dots" aria-hidden="true"></span>' +
            '<span class="bk-breakdown-amt">' + esc(global.LyctBookingFees.formatCurrency(ln.amount, v.currency)) + '</span>' +
          '</div>'
        );
      }).join('') : '';

      var notes = global.LyctBookingFees.formatFootnotes(v, lang, crossesBorder()).map(function (n) {
        return '<li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="flex-shrink:0;margin-top:2px;" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg><span>' + esc(n) + '</span></li>';
      }).join('');

      var breakdownHtml =
        '<section class="bk-detail-section bk-fee-drawer"><details><summary>' + esc(t('Price breakdown', '费用明细')) + '</summary>' +
          (lines || (isPending ? '<p style="margin:0;color:var(--lyct-muted);font-size:14px;">' + esc(t('This route requires a tailored manual quote from our concierge.', '该路线将由客服人工核价确认，提交预约后客服会尽快与您联系。')) + '</p>' : '')) +
          '<ul class="bk-breakdown-notes">' + notes + '</ul>' +
        '</details></section>';

      return showroomHtml + (shortLead ? '<p class="bk-glass-panel" role="status" style="padding:12px 16px;">' + esc(shortLead) + '</p>' : '') +
        breakdownHtml + '<div data-bk-border>' + borderDetails(v) + '</div>' + includedHtml;
    }

    function formPaymentMessage() {
      var email = state.form.bookingFor === 'OTHER' ? state.form.bookerEmail : state.form.passengerEmail;
      return paymentMessage(!isZh() || isValidEmail(email.trim()));
    }

    function requiresEmail(person) {
      return !isZh() && person === (state.form.bookingFor === 'OTHER' ? 'booker' : 'passenger');
    }

    function emailField(person, id, label, optionalLabel) {
      var key = person + 'Email';
      var required = requiresEmail(person);
      return '<label class="ly-field__label" for="' + id + '">' + esc(required ? label : optionalLabel) +
        (required ? '<span class="ly-field__req" aria-hidden="true">*</span>' : '') + '</label>' +
        '<input id="' + id + '" autocomplete="section-' + person + ' email" class="ly-field__input" type="email" value="' +
          esc(state.form[key]) + '" data-f="' + key + '" placeholder="name@example.com" aria-describedby="' + id + '-error' +
          (required ? ' ' + id + '-hint" required' : '"') + ' />' +
        (required ? '<small id="' + id + '-hint">We’ll send your trip details here</small>' : '') +
        '<span class="ly-field__error" id="' + id + '-error" data-ferr="' + key + '" aria-live="polite"></span>';
    }

    function phoneField(person, id) {
      var dial = state.form[person + 'Dial'];
      if (!/^\+[1-9]\d*$/.test(dial)) dial = '+86';
      var iso = state.form[person + 'Iso'] || LEGACY_DIAL_REGIONS[dial] || '';
      var value = state.form[person + 'Phone'];
      var label = t('Country code', '国际区号');
      var search = t('Search countries or calling codes', '搜索国家、地区或区号');
      return '<div class="bk-phone-picker" data-dial-picker="' + person + '" data-exact="' + (state.form[person + 'Exact'] ? '1' : '0') + '" data-dial="' + esc(dial) + '" data-iso="' + esc(iso) + '">' +
        '<button type="button" data-dial-toggle aria-expanded="false" aria-haspopup="dialog" aria-controls="' + id + '-panel" aria-label="' + esc(label + ', ' + iso + ' ' + dial) + '">' +
          '<span class="bk-dial-iso">' + esc(iso) + '</span><span class="bk-dial-number">' + esc(dial) + '</span>' +
          '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2.5 4.5 3.5 3 3.5-3" stroke="currentColor" stroke-linecap="round"/></svg></button>' +
        '<span class="bk-phone-divider" aria-hidden="true"></span><input id="' + id + '" autocomplete="section-' + person + ' tel" type="tel" value="' +
          esc(displayPhone(dial, value, state.form[person + 'Exact'])) + '" data-f="' + person + 'Phone" placeholder="' + esc(global.LyctPhonePicker.placeholder(iso, isZh())) + '" aria-required="true" aria-describedby="' + id + '-error">' +
        '<div class="bk-dial-panel" data-dial-panel id="' + id + '-panel" role="dialog" aria-label="' + esc(label) + '" hidden>' +
          '<input type="text" inputmode="search" role="combobox" autocomplete="off" spellcheck="false" aria-expanded="true" aria-autocomplete="list" aria-controls="' + id + '-codes" aria-label="' +
          esc(search) + '" placeholder="' + esc(search) + '"><div role="listbox" id="' + id + '-codes" aria-label="' + esc(label) + '"></div><div role="status"></div>' +
        '</div></div>';
    }

    function renderStepper(key, id, label, less, more, min) {
      var value = state.form[key];
      function button(step, name, disabled) {
        return '<button type="button" data-count-step="' + step + '" aria-label="' + esc(name) + '" aria-controls="' + id + '"' +
          (disabled ? ' disabled' : '') + '><span aria-hidden="true">' + (step < 0 ? '−' : '+') + '</span></button>';
      }
      return '<div class="ly-field"><label class="ly-field__label bk-count-label" for="' + id + '">' + countIcon(key) + esc(label) + '</label>' +
        '<div class="bk-stepper">' + button(-1, less, Number(value) <= min) +
          '<input id="' + id + '" type="number" inputmode="numeric" min="' + min + '" max="60" step="1" value="' + esc(value) +
          '" data-f="' + key + '" aria-required="true" aria-describedby="bk-capacity-hint ' + id + '-error">' + button(1, more, Number(value) >= 60) +
        '</div><span class="ly-field__error" id="' + id + '-error" data-ferr="' + key + '" aria-live="polite"></span></div>';
    }

    function luggageNote(v) {
      return v && v.maxLuggage === 4 ?
        '<p class="bk-luggage-note">' + esc(t('Count luggage as 24-inch suitcases. If you have more 20-inch cases (for example, 6), enter 4 and add the count and sizes in the notes.', '按 24 寸大箱计。20 寸小箱较多时（比如 6 件），请填 4 并在备注写明件数和尺寸。')) + '</p>' : '';
    }

    function capacityHint(v) {
      var passengers = Number(state.form.passengerCount);
      var bags = Number(state.form.luggageCount);
      if (!v) return '';
      var message = t('This vehicle fits up to ' + v.maxPassengers + ' passengers and ' + v.maxLuggage + ' bags.',
        '当前车型最多可乘 ' + v.maxPassengers + ' 人、放 ' + v.maxLuggage + ' 件行李。');
      if (!Number.isInteger(passengers) || !Number.isInteger(bags) || bags < 0 || passengers < 1 ||
          passengers > 60 || bags > 60 || (passengers <= v.maxPassengers && bags <= v.maxLuggage)) {
        return '<p class="bk-cap-note">' + esc(message) + '</p>';
      }
      var fits = state.vehicles.find(function (item) {
        return item.maxPassengers >= passengers && item.maxLuggage >= bags;
      });
      var action;
      if (fits) {
        var fare = fits.status === 'ok' && fits.total != null ?
          global.LyctBookingFees.formatCurrency(fits.total, fits.currency) : t('Manual quote', '需人工报价');
        action = '<button type="button" data-fit-vehicle="' + esc(fits.vehicleType) + '">' +
          esc(t('Switch to ' + fits.name, '改选' + fits.name) + ' · ' + fare) + '</button>';
      } else {
        action = chatLink('data-bk-chat', t('Ask about larger vehicles', '咨询大车或多车安排'));
      }
      return '<div class="bk-cap-warn"><span role="status">' + esc(message) + '</span> ' + action + '</div>';
    }

    function render() {
      var active = document.activeElement;
      var editing = root.contains(active) && active.matches('input[data-f],textarea[data-f],select[data-f]');
      var editingCharterHours = root.contains(active) && active.id === 'bk-charter-hours';
      var selection = editing && active.selectionStart != null
        ? [active.selectionStart, active.selectionEnd, active.selectionDirection] : null;
      if (formObserver) formObserver.disconnect();
      var oldHost = document.getElementById('bk-modify-host');
      var editorFocus = oldHost && oldHost.contains(active) ? active : null;
      if (editor && (!state.modifyOpen || state.confirmed || state.submitting)) {
        editor.destroy();
        editor = null;
      }
      if (state.confirmed) {
        renderConfirmed();
        return;
      }
      if (state.requestAlreadyUsed) {
        var help = {message: t('Hello, could you help me find my booking?', '您好，请帮我找回预约。')};
        root.innerHTML = '<section class="bk-confirmed ly-card">' +
          '<h1 class="ly-h1" tabindex="-1">' + esc(t('We may already have your request', '您的预约可能已提交')) + '</h1>' +
          '<p class="bk-confirmed__lead">' + esc(t('Check My trips for your reference. If you can’t find it, our concierge can help.', '请到「我的行程」查看预约编号。若未找到，客服可以帮您核实。')) + '</p>' +
          '<div class="bk-confirmed__actions"><a class="ly-btn ly-btn--primary" href="/trip.html">' + esc(t('View my trips', '查看我的行程')) + '</a>' +
          chatLink('class="ly-btn ly-btn--secondary"', t('Find my booking', '联系客服找回'), '', help) + '</div>' +
          '<a class="ly-link-more" href="/booking.html?new=1">' + esc(t('Start a different booking', '预订其他行程')) + '</a></section>';
        return;
      }

      var v = selectedVehicle();
      var ot = effectiveOrderType();
      var originDriver = driverAddressHtml(state.draft.origin);
      var destDriver = state.draft.dest ? driverAddressHtml(state.draft.dest) : '';

      var priceModalHtml = '';
      if (state.priceModal) {
        var isNowPending = state.priceModal.status !== 'ok' || state.priceModal.total == null;
        var modalMsg = isNowPending
          ? t('This route now requires a manual quote from our concierge.', '该路线当前需人工报价，是否按人工报价继续提交？')
          : t('The estimated fare has been updated to ' + global.LyctBookingFees.formatCurrency(state.priceModal.total, 'CNY') + '. Confirm to continue.', '预估价已更新为 ' + global.LyctBookingFees.formatCurrency(state.priceModal.total, 'CNY') + '，确认后重新提交。');
        priceModalHtml =
          '<dialog class="bk-modal bk-glass-panel" aria-label="' + esc(t('Fare updated', '价格更新提示')) + '">' +
              '<h2 class="bk-form-title">' + esc(t('Estimated Fare Updated', '预估价已更新')) + '</h2>' +
              '<p style="margin:0 0 24px;color:var(--lyct-muted);">' + esc(modalMsg) + '</p>' +
              (isNowPending ? conciergeActions() : '') +
              '<div style="display:flex;gap:12px;justify-content:flex-end;">' +
                '<button type="button" class="ly-btn ly-btn--secondary ly-btn--sm" data-modal-cancel>' + esc(t('Cancel', '取消')) + '</button>' +
                '<button type="button" class="ly-btn ly-btn--primary ly-btn--sm" data-modal-confirm>' + esc(t('Confirm & Submit', '确认并提交')) + '</button>' +
              '</div>' +
          '</dialog>';
      }

      root.innerHTML =
        // Top Compact Liquid Glass Summary Pills (Blacklane image_5.png)
        '<div class="bk-top-pills">' +
          '<button type="button" class="bk-glass-pill" data-bk-modify aria-expanded="' + state.modifyOpen + '">' +
            '<span class="bk-glass-pill__muted">' + esc(serviceName(ot, state.hkmoCharterPricingActive ? charterHours(v) : null)) + '</span>' +
            '<strong class="bk-summary__route">' + esc(routeText()) + '</strong>' +
          '</button>' +
          '<button type="button" class="bk-glass-pill" data-bk-modify aria-expanded="' + state.modifyOpen + '">' +
            '<span>' + esc(formatBjDisplay(state.draft.useTime, state.draft.origin.city)) +
              (state.draft.returnTime ? ' · ' + esc(t('Return ', '返程 ')) + esc(formatBjDisplay(state.draft.returnTime, state.draft.dest && state.draft.dest.city)) : '') +
            '</span>' +
            '<span class="bk-glass-pill__muted">' + esc(state.modifyOpen ? t('Close', '收起') : t('Edit', '修改')) + '</span>' +
          '</button>' +
        '</div>' +
        ((originDriver || destDriver) ? '<div class="bk-route-addresses">' + originDriver + destDriver + '</div>' : '') +
        '<div id="bk-modify-host" class="bk-modify-host"' + (state.modifyOpen ? '' : ' hidden') + '></div>' +

        // Main 2-column Layout
        '<div class="bk-layout">' +
          '<section class="bk-col-vehicles">' +
            '<h1 class="ly-h1" style="color:var(--lyct-navy);margin:0 0 20px;">' + esc(t('Choose a vehicle', '选择车型')) + '</h1>' +
            charterHoursControl(v) +
            '<div data-bk-vehicles>' + renderVehicleShowcase() + '</div>' +
          '</section>' +

          '<aside id="bk-form-panel" class="bk-col-form bk-sticky-col">' +
            '<div class="bk-glass-panel">' +
              '<h2 class="bk-form-title">' + esc(t('Passenger details', '乘客信息')) + '</h2>' +

              '<form id="bk-submit-form" novalidate>' +
                '<div style="position:absolute;left:-9999px;opacity:0;pointer-events:none;" aria-hidden="true">' +
                  '<label>Leave blank <input type="text" name="hpField" tabindex="-1" autocomplete="off" value="' + esc(state.form.hpField) + '" /></label>' +
                '</div>' +

                (isAirport() ? (
                  '<div class="ly-field" style="margin-bottom:14px;">' +
                    '<span class="ly-field__label">' + esc(t('Flight Type', '航班类型')) + '<span class="ly-field__req">*</span></span>' +
                    '<div class="bw-pill-group" role="radiogroup">' +
                      '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.form.flightScope === 'DOMESTIC') + '" data-flight-scope="DOMESTIC">' + esc(t('Domestic', '国内航班')) + '</button>' +
                      '<button type="button" class="bw-subpill" role="radio" aria-checked="' + (state.form.flightScope === 'INTL') + '" data-flight-scope="INTL">' + esc(t('International', '国际航班')) + '</button>' +
                    '</div>' +
                  '</div>'
                ) : '') +

                // Blacklane-style Big Radio Cards for SELF / OTHER (image_5.png)
                '<div class="bk-for-cards" role="radiogroup" aria-label="' + esc(t('Booking for', '为谁预订')) + '">' +
                  '<button type="button" class="bk-for-card" role="radio" aria-checked="' + (state.form.bookingFor === 'SELF') + '" data-booking-for="SELF">' +
                    '<span class="bk-for-card__icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span>' +
                    '<span><span class="bk-for-card__title">' + esc(t('Book for myself', '为自己预订')) + '</span><span class="bk-for-card__sub">' + esc(t('Concierge contacts you directly', '客服将直接与您联系确认')) + '</span></span>' +
                  '</button>' +
                  '<button type="button" class="bk-for-card" role="radio" aria-checked="' + (state.form.bookingFor === 'OTHER') + '" data-booking-for="OTHER">' +
                    '<span class="bk-for-card__icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>' +
                    '<span><span class="bk-for-card__title">' + esc(t('Book for a guest', '为他人预订')) + '</span><span class="bk-for-card__sub">' + esc(t('Provide booker and passenger details', '填写预订人与乘车人信息')) + '</span></span>' +
                  '</button>' +
                '</div>' +

                (state.form.bookingFor === 'OTHER' ? (
                  '<div class="bk-booker-box">' +
                    '<p class="bk-subhead">' + esc(t('Booker Details (concierge contacts booker)', '预订人信息（客服将联系预订人）')) + '</p>' +
                    '<div class="ly-field" style="margin-bottom:12px;">' +
                      '<label class="ly-field__label" for="bk-bname">' + esc(t('Booker Name', '预订人姓名')) + '<span class="ly-field__req">*</span></label>' +
                      '<input id="bk-bname" autocomplete="section-booker name" class="ly-field__input" type="text" value="' + esc(state.form.bookerName) + '" data-f="bookerName" placeholder="' + esc(t('Full name (as on passport)', '2–50 个字')) + '" aria-required="true" />' +
                      '<span class="ly-field__error" data-ferr="bookerName" aria-live="polite"></span>' +
                    '</div>' +
                    '<div class="ly-field" style="margin-bottom:12px;">' +
                      '<label class="ly-field__label" for="bk-bphone">' + esc(t('Booker Phone', '预订人手机号')) + '<span class="ly-field__req">*</span></label>' +
                      phoneField('booker', 'bk-bphone') +
                      '<span class="ly-field__error" id="bk-bphone-error" data-ferr="bookerPhone" aria-live="polite"></span>' +
                    '</div>' +
                    '<div class="ly-field">' +
                      emailField('booker', 'bk-bemail', 'Booker Email', t('Booker Email (optional)', '预订人邮箱（选填）')) +
                    '</div>' +
                  '</div>'
                ) : '') +

                '<div class="ly-field" style="margin-bottom:12px;">' +
                  '<label class="ly-field__label" for="bk-pname">' + esc(t('Passenger Name', '乘车人姓名')) + '<span class="ly-field__req">*</span></label>' +
                  '<input id="bk-pname" autocomplete="section-passenger name" class="ly-field__input" type="text" value="' + esc(state.form.passengerName) + '" data-f="passengerName" placeholder="' + esc(t('Full name (as on passport)', '2–50 个字')) + '" aria-required="true" />' +
                  '<span class="ly-field__error" data-ferr="passengerName" aria-live="polite"></span>' +
                '</div>' +

                '<div class="ly-field" style="margin-bottom:12px;">' +
                  '<label class="ly-field__label" for="bk-pphone">' + esc(t('Phone Number', '手机号')) + '<span class="ly-field__req">*</span></label>' +
                  phoneField('passenger', 'bk-pphone') +
                  '<span class="ly-field__error" id="bk-pphone-error" data-ferr="passengerPhone" aria-live="polite"></span>' +
                '</div>' +

                '<div class="ly-field" style="margin-bottom:12px;">' +
                  emailField('passenger', 'bk-pemail', 'Email', t('Email (optional)', '邮箱（选填）')) +
                '</div>' +

                '<div class="bk-two-col" style="margin-bottom:12px;">' +
                  renderStepper('passengerCount', 'bk-pax', t('Passengers', '乘客'), t('Decrease passengers', '减少乘客'), t('Increase passengers', '增加乘客'), 1) +
                  renderStepper('luggageCount', 'bk-lug', t('Luggage', '行李'), t('Decrease luggage', '减少行李'), t('Increase luggage', '增加行李'), 0) +
                '</div>' +
                '<div id="bk-capacity-hint" data-capacity-hint>' + capacityHint(v) + '</div>' +
                '<div data-luggage-note>' + luggageNote(v) + '</div>' +

                (isAirport() ? (
                  '<div class="ly-field" style="margin-bottom:12px;">' +
                    '<label class="ly-field__label" for="bk-flight">' + esc(t('Flight Number', '航班号')) + (isPickup() ? '<span class="ly-field__req">*</span>' : esc(t(' (optional)', '（选填）'))) + '</label>' +
                    '<input id="bk-flight" class="ly-field__input" type="text" value="' + esc(state.form.flightNo) + '" data-f="flightNo" aria-describedby="bk-flight-hint bk-flight-error" autocapitalize="characters" spellcheck="false" placeholder="CX123 / CZ3101"' + (isPickup() ? ' aria-required="true"' : '') + ' />' +
                    '<span class="bk-flight-hint" id="bk-flight-hint" aria-live="polite">' + esc(flightHint(state.form.flightNo)) + '</span>' +
                    '<span class="ly-field__error" id="bk-flight-error" data-ferr="flightNo" aria-live="polite"></span>' +
                  '</div>'
                ) : '') +

                (!isZh() && isPickup() ?
                  '<div class="ly-field" style="margin-bottom:12px;">' +
                    '<label class="ly-field__label" for="bk-sign">Name on sign (optional)</label>' +
                    '<input id="bk-sign" class="ly-field__input" type="text" maxlength="50" value="' +
                      esc(state.form.nameOnSign) + '" data-f="nameOnSign" />' +
                  '</div>' : '') +
                '<div class="ly-field" style="margin-bottom:14px;">' +
                  '<label class="ly-field__label" for="bk-note">' + esc(t('Notes (optional)', '备注（选填）')) + '</label>' +
                  '<textarea id="bk-note" class="ly-field__textarea" maxlength="500" data-f="note" placeholder="' + esc(t('Child seat or other special requests…', '举牌姓名、儿童座椅或其他需求…')) + '">' + esc(state.form.note) + '</textarea>' +
                '</div>' +

                '<div class="bk-consent">' +
                  '<label class="bk-check">' +
                    '<input type="checkbox" data-f="consentTerms"' + (state.form.consentTerms ? ' checked' : '') + ' />' +
                    '<span>' + esc(t('I agree to the ', '我已阅读并同意')) + '<a href="' + t('', '/zh-cn') + '/terms.html" target="_blank" rel="noopener">' + esc(t('Terms of Service', '《用户协议》')) + '</a></span>' +
                  '</label>' +
                  '<label class="bk-check">' +
                    '<input type="checkbox" data-f="consentPrivacy"' + (state.form.consentPrivacy ? ' checked' : '') + ' />' +
                    '<span>' + esc(t('I agree to the ', '我已阅读并同意')) + '<a href="' + t('', '/zh-cn') + '/privacy.html" target="_blank" rel="noopener">' + esc(t('Privacy Policy', '《隐私政策》')) + '</a></span>' +
                  '</label>' +
                  '<span class="ly-field__error" data-ferr="consent" aria-live="polite"></span>' +
                '</div>' +

                (state.submitError ? '<div class="bk-submit-error" role="alert">' + state.submitError + conciergeActions(true) + '</div>' : '') +

                '<div class="bk-submit-summary"><div><b data-current-name aria-live="polite">' + esc(v ? v.name : t('Select a vehicle', '请先选择车型')) + '</b>' +
                  '<small>' + esc(t('Estimate · final price confirmed by our concierge', '预估价 · 以客服确认为准')) + '</small></div>' +
                  '<strong data-current-fare>' + summaryFare(v) + '</strong></div>' +
                '<p class="bk-payment-note">' + esc(formPaymentMessage()) + '</p>' +
                '<button type="submit" class="ly-btn ly-btn--primary ly-btn--lg bk-cta-sweep" style="width:100%;margin-top:12px;"' +
                  (state.submitting || state.loading || Boolean(state.quoteError) || !v ? ' disabled' : '') +
                  (state.submitting ? ' aria-busy="true"' : '') + '>' +
                  esc(state.submitting ? t('Submitting…', '提交中…') : t('Submit booking request', '提交预约')) +
                '</button>' +
              '</form>' +

              '<div class="bk-enterprise-cta">' +
                '<a href="https://www.lyctrides.com/login" class="ly-link-more" style="font-size:14px;" rel="noopener">' +
                  esc(t('Corporate client? Sign in to book', '企业客户？登录平台下单')) +
                '</a>' +
              '</div>' +
            '</div>' +
          '</aside>' +
        '</div>' +

        (v && !state.loading && !state.quoteError ? (
          '<div class="bk-mobile-bar">' +
            '<div>' +
              '<div data-current-name style="font-size:13px;color:var(--lyct-muted);">' + esc(v.name) + '</div>' +
              '<div data-current-fare class="bk-price-num" style="font-size:18px;">' + summaryFare(v) + '</div>' +
            '</div>' +
            '<button type="button" class="ly-btn ly-btn--primary ly-btn--sm" data-bk-scroll-form>' + esc(t('Continue', '继续')) + '</button>' +
          '</div>'
        ) : '') +
        priceModalHtml;

      if (state.submitting) {
        root.querySelectorAll('button, input, select, textarea').forEach(function (field) {
          field.disabled = true;
        });
        return;
      }
      if (state.modifyOpen) {
        var host = document.getElementById('bk-modify-host');
        if (editor && oldHost) {
          host.replaceWith(oldHost);
          if (editorFocus) editorFocus.focus({ preventScroll: true });
        } else editor = global.LyctBookingWidget.mount(host, {
          onPhoto: false, initial: state.draft, submitLabel: t('Update quote', '更新报价'),
          onSubmit: function (newDraft) {
            state.draft = newDraft;
            state.modifyOpen = false;
            state.hkmoCharterPricingActive = false;
            state.clientRequestId = requestIdFor(newDraft, true);
            saveProgress();
            loadQuote();
          }
        });
      }
      bindDom();
      if (editingCharterHours) {
        var duration = root.querySelector('#bk-charter-hours');
        if (duration) duration.focus({ preventScroll: true });
      }
      if (editing) {
        var field = root.querySelector('[data-f="' + active.dataset.f + '"]');
        if (field && !field.disabled) {
          field.focus({ preventScroll: true });
          if (selection) field.setSelectionRange.apply(field, selection);
        }
      }
    }

    function selectVehicle(type, focusSelector) {
      if (state.submitting || state.priceModal || !type || type === state.selectedType) return;
      var vehicle = state.vehicles.find(function (item) { return item.vehicleType === type; });
      if (!vehicle) return;
      var details = Array.from(root.querySelectorAll('[data-bk-vehicles] details')).map(function (el) { return el.open; });
      state.selectedType = type;
      preferredType = type;
      saveProgress();
      var gallery = root.querySelector('[data-bk-vehicles]');
      gallery.innerHTML = renderVehicleShowcase();
      refreshConciergeLinks();
      gallery.querySelectorAll('details').forEach(function (el, i) { el.open = details[i]; });
      root.querySelectorAll('[data-current-name]').forEach(function (el) { el.textContent = vehicle.name; });
      root.querySelectorAll('[data-current-fare]').forEach(function (el) { el.innerHTML = summaryFare(vehicle); });
      root.querySelector('[data-capacity-hint]').innerHTML = capacityHint(vehicle);
      root.querySelector('[data-luggage-note]').innerHTML = luggageNote(vehicle);
      bindShowroom();
      var picker = gallery.querySelector('.bk-tier-picker');
      var active = picker.querySelector('[aria-pressed="true"]');
      if (active && picker.scrollWidth > picker.clientWidth) {
        picker.scrollLeft += active.getBoundingClientRect().left - picker.getBoundingClientRect().left - (picker.clientWidth - active.offsetWidth) / 2;
      }
      var target = root.querySelector(focusSelector);
      if (target) target.focus({ preventScroll: true });
    }

    function stepVehicle(step, focusSelector) {
      var index = state.vehicles.findIndex(function (v) { return v.vehicleType === state.selectedType; });
      var next = state.vehicles[(index + step + state.vehicles.length) % state.vehicles.length];
      if (next) selectVehicle(next.vehicleType, focusSelector);
    }

    function syncStageZoom() {
      var stage = root.querySelector('.bk-stage');
      if (!stage) return;
      stage.toggleAttribute('data-magnified', Boolean(global.visualViewport && global.visualViewport.scale > 1));
      var image = stage.querySelector('.bk-stage-car');
      if (!image) return;
      var source = image.parentElement.querySelector('source');
      var srcset = stageSrcset(STAGE[stage.dataset.stageKey][0], image);
      if (source.srcset !== srcset) source.srcset = srcset;
    }

    function bindShowroom() {
      root.querySelectorAll('[data-vehicle-select]').forEach(function (button) {
        button.addEventListener('click', function () {
          if (button.getAttribute('aria-pressed') === 'true') return;
          var focus = button.hasAttribute('data-seat-group') ? '.bk-lens-btn[aria-pressed="true"]' :
            '.bk-tier-picker [aria-pressed="true"]';
          selectVehicle(button.dataset.vehicleSelect, focus);
        });
      });
      root.querySelectorAll('[data-stage-nav]').forEach(function (button) {
        button.addEventListener('click', function () {
          stepVehicle(Number(button.dataset.stageNav), '[data-stage-nav="' + button.dataset.stageNav + '"]');
        });
      });
      var stage = root.querySelector('.bk-stage');
      if (stage) {
        syncStageZoom();
        var start = null;
        function cancelDrag() {
          start = null;
          stage.style.removeProperty('--drag-x');
        }
        stage.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          stepVehicle(e.key === 'ArrowLeft' ? -1 : 1, '.bk-stage');
        });
        stage.addEventListener('pointerdown', function (e) {
          if (!e.isPrimary) { cancelDrag(); return; }
          if (e.button !== 0 || stage.hasAttribute('data-magnified') || e.target.closest('button')) return;
          start = { id: e.pointerId, x: e.clientX, y: e.clientY };
          stage.setPointerCapture(e.pointerId);
        });
        stage.addEventListener('pointermove', function (e) {
          if (!start || e.pointerId !== start.id) return;
          stage.style.setProperty('--drag-x', Math.max(-50, Math.min(50, (e.clientX - start.x) * .4)) + 'px');
        });
        stage.addEventListener('pointerup', function (e) {
          if (!start || e.pointerId !== start.id) return;
          var dx = e.clientX - start.x;
          var dy = e.clientY - start.y;
          cancelDrag();
          if (Math.abs(dx) > 32 && Math.abs(dx) > 1.5 * Math.abs(dy)) stepVehicle(dx < 0 ? 1 : -1, '.bk-stage');
        });
        stage.addEventListener('pointercancel', function (e) {
          if (start && e.pointerId === start.id) cancelDrag();
        });
      }
    }

    function bindDom() {
      var duration = root.querySelector('#bk-charter-hours');
      if (duration) duration.addEventListener('change', function () {
        var hours = Number(duration.value);
        if (state.submitting || !validCharterHours(hours)) return;
        state.draft = Object.assign({}, state.draft, { charterHours: hours });
        state.clientRequestId = requestIdFor(state.draft, true);
        try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state.draft)); } catch (_) {}
        saveProgress();
        loadQuote();
      });
      root.querySelectorAll('[data-dial-picker]').forEach(function (host) {
        var person = host.dataset.dialPicker;
        global.LyctPhonePicker.attach(host, function (iso, dial, phone, exact) {
          phoneChoiceTouched[person] = true;
          state.form[person + 'Iso'] = iso;
          state.form[person + 'Dial'] = dial;
          state.form[person + 'Phone'] = phone;
          state.form[person + 'Exact'] = exact ? 1 : 0;
          saveProgress();
        });
      });
      root.querySelectorAll('[data-bk-modify]').forEach(function (modBtn) {
        modBtn.addEventListener('click', function () {
          state.modifyOpen = !state.modifyOpen;
          render();

        });
      });

      var retryBtn = root.querySelector('[data-bk-retry]');
      if (retryBtn) retryBtn.addEventListener('click', loadQuote);

      bindShowroom();

      root.querySelectorAll('[data-flight-scope]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.form.flightScope = btn.getAttribute('data-flight-scope');
          saveProgress();
          loadQuote();
        });
      });

      root.querySelectorAll('[data-booking-for]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.form.bookingFor = btn.getAttribute('data-booking-for');
          saveProgress();
          render();
        });
      });

      root.querySelectorAll('[data-f]').forEach(function (el) {
        var key = el.getAttribute('data-f');
        var evt = (el.type === 'checkbox' || el.tagName === 'SELECT') ? 'change' : 'input';
        if (key === 'bookerPhone' || key === 'passengerPhone' || key === 'flightNo') {
          el.addEventListener('blur', function () {
            if (key === 'flightNo') {
              el.value = el.value.replace(/\s+/g, '').toUpperCase();
            } else {
              var person = key === 'bookerPhone' ? 'booker' : 'passenger';
              el.value = displayPhone(state.form[person + 'Dial'], el.value, state.form[person + 'Exact']);
            }
            state.form[key] = el.value;
            saveProgress();
          });
        }
        el.addEventListener(evt, function () {
          if (el.type === 'checkbox') state.form[key] = el.checked;
          else if (el.type === 'number') state.form[key] = el.value;
          else state.form[key] = el.value;
          if (key === 'flightNo') root.querySelector('#bk-flight-hint').textContent = flightHint(el.value);
          if (key === 'bookerEmail' || key === 'passengerEmail') {
            root.querySelector('.bk-payment-note').textContent = formPaymentMessage();
          }
          if (RESUMABLE_FIELDS.includes(key)) saveProgress();
          if (key === 'passengerCount' || key === 'luggageCount') {
            var buttons = el.parentElement.querySelectorAll('[data-count-step]');
            buttons[0].disabled = Number(el.value) <= Number(el.min);
            buttons[1].disabled = Number(el.value) >= Number(el.max);
            root.querySelector('[data-capacity-hint]').innerHTML = capacityHint(selectedVehicle());
            refreshConciergeLinks();
          }
        });
      });

      root.querySelectorAll('[data-count-step]').forEach(function (button) {
        button.addEventListener('click', function () {
          var input = document.getElementById(button.getAttribute('aria-controls'));
          if (button.dataset.countStep === '1') input.stepUp();
          else input.stepDown();
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });

      var hp = root.querySelector('input[name="hpField"]');
      if (hp) hp.addEventListener('input', function () { state.form.hpField = hp.value; });

      var bar = root.querySelector('.bk-mobile-bar');
      if (bar) {
        formObserver = new IntersectionObserver(function (entries) {
          bar.hidden = entries[0].isIntersecting;
        });
        formObserver.observe(root.querySelector('#bk-submit-form'));
      }
      var scrollBtn = root.querySelector('[data-bk-scroll-form]');
      if (scrollBtn) {
        scrollBtn.addEventListener('click', function () {
          var panel = document.getElementById('bk-form-panel');
          if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }

      var modal = root.querySelector('dialog.bk-modal');
      if (modal) {
        modal.showModal();
        modal.addEventListener('cancel', function () { state.priceModal = null; render(); });
      }
      var mCancel = root.querySelector('[data-modal-cancel]');
      if (mCancel) mCancel.addEventListener('click', function () { state.priceModal = null; render(); });
      var mConfirm = root.querySelector('[data-modal-confirm]');
      if (mConfirm) {
        mConfirm.addEventListener('click', function () {
          var v = selectedVehicle();
          if (v && state.priceModal) {
            v.status = state.priceModal.status;
            v.total = state.priceModal.total;
          }
          state.priceModal = null;
          submitBooking();
        });
      }

      var formEl = document.getElementById('bk-submit-form');
      if (formEl) {
        formEl.addEventListener('submit', function (e) {
          e.preventDefault();
          submitBooking();
        });
      }
    }

    function setFerr(key, msg) {
      var el = root.querySelector('[data-ferr="' + key + '"]');
      if (el) el.textContent = msg;
    }

    function flightHint(value) {
      value = value.replace(/\s+/g, '').toUpperCase();
      return value && !/^(?:[A-Z][A-Z0-9]|[0-9][A-Z])\d{1,4}[A-Z]?$/.test(value)
        ? t('Check the flight number. You can still submit a charter or other special flight.', '请核对航班号。包机等特殊航班可继续提交。') : '';
    }
    function validateEmail(person) {
      var key = person + 'Email';
      var email = state.form[key].trim();
      if (!email && requiresEmail(person)) {
        setFerr(key, 'Enter the email address for your trip details.');
        return false;
      }
      if (email && !isValidEmail(email)) {
        setFerr(key, t('Invalid email format.', '邮箱格式不正确。'));
        return false;
      }
      return true;
    }

    function validateForm() {
      root.querySelectorAll('[data-ferr]').forEach(function (el) { el.textContent = ''; });
      var ok = true;
      var f = state.form;

      if (f.bookingFor === 'OTHER') {
        var bn = f.bookerName.trim();
        if (bn.length < 2 || bn.length > 50) { setFerr('bookerName', t('Enter 2–50 characters.', '请输入 2–50 字姓名。')); ok = false; }
        var bp = toE164(f.bookerDial, f.bookerPhone, f.bookerExact);
        if (!isValidE164(bp)) { setFerr('bookerPhone', phoneError(f.bookerDial, bp)); ok = false; }
        if (!validateEmail('booker')) ok = false;
      }

      ['passengerCount', 'luggageCount'].forEach(function (key) {
        var min = key === 'passengerCount' ? 1 : 0;
        var count = Number(f[key]);
        if (f[key] === '' || !Number.isInteger(count) || count < min || count > 60) {
          setFerr(key, t('Enter a whole number from ' + min + ' to 60.', '请输入 ' + min + ' 到 60 之间的整数。'));
          ok = false;
        }
      });
      var pn = f.passengerName.trim();
      if (pn.length < 2 || pn.length > 50) { setFerr('passengerName', t('Enter 2–50 characters.', '请输入 2–50 字姓名。')); ok = false; }
      var pp = toE164(f.passengerDial, f.passengerPhone, f.passengerExact);
      if (!isValidE164(pp)) { setFerr('passengerPhone', phoneError(f.passengerDial, pp)); ok = false; }
      if (!validateEmail('passenger')) ok = false;
      if (isAirport()) {
        f.flightNo = f.flightNo.replace(/\s+/g, '').toUpperCase();
      }
      if (isPickup() && !f.flightNo.trim()) { setFerr('flightNo', t('Flight number is required for airport pickup.', '接机必须填写航班号。')); ok = false; }
      if (!f.consentTerms || !f.consentPrivacy) { setFerr('consent', t('Please agree to both Terms of Service and Privacy Policy.', '请先勾选同意《用户协议》与《隐私政策》。')); ok = false; }

      return ok;
    }

    function buildPayload() {
      var v = selectedVehicle();
      var f = state.form;
      var isOther = f.bookingFor === 'OTHER';
      var payload = {
        clientRequestId: state.clientRequestId,
        hpField: f.hpField || '',
        orderType: effectiveOrderType(),
        useTime: state.draft.useTime,
        origin: Object.assign({}, state.draft.origin),
        dest: state.draft.dest ? Object.assign({}, state.draft.dest) : null,
        direction: state.draft.direction || 'ONE_WAY',
        returnTime: state.draft.returnTime || null,
        vehicleType: v.vehicleType,
        displayedTotal: v.status === 'ok' && v.total != null ? v.total : null,
        bookingFor: f.bookingFor,
        // P1 contract: explicitly pass booker: null when bookingFor === 'SELF'
        booker: isOther ? {
          name: f.bookerName.trim(),
          phone: toE164(f.bookerDial, f.bookerPhone, f.bookerExact),
          email: f.bookerEmail.trim() || null,
        } : null,
        passenger: {
          name: f.passengerName.trim(),
          phone: toE164(f.passengerDial, f.passengerPhone, f.passengerExact),
          email: f.passengerEmail.trim() || null,
        },
        passengerCount: Number(f.passengerCount),
        luggageCount: Number(f.luggageCount),
        flightNo: isAirport() && f.flightNo.trim() ? f.flightNo.trim() : null,
        note: f.note.trim() ? f.note.trim().slice(0, 500) : null,
        lang: isZh() ? 'cn' : 'en',
        consent: {
          terms: Boolean(f.consentTerms),
          privacy: Boolean(f.consentPrivacy),
          version: document.querySelector('meta[name="booking-consent-version"]').content,
        },
      };
      if (state.hkmoCharterPricingActive) payload.charterHours = charterHours(v);
      if (isPickup() && f.nameOnSign.trim()) payload.nameOnSign = f.nameOnSign.trim();
      return payload;
    }

    function submitBooking() {
      if (state.submitting || state.loading || state.quoteError || state.requestAlreadyUsed) return;
      if (!validateForm()) {
        var error = root.querySelector('[data-ferr]:not(:empty)');
        var field = error && (error.dataset.ferr === 'consent'
          ? root.querySelector('.bk-consent input:not(:checked)')
          : root.querySelector('[data-f="' + error.dataset.ferr + '"]'));
        if (field) field.focus();
        return;
      }
      var v = selectedVehicle();
      if (!v) return;

      var payload = buildPayload();
      if (state.supportsTripView) payload.viewProof = global.LyctTripLinks.proofFor(state.clientRequestId);
      var vehicleName = v.name;
      state.submitting = true;
      state.submitError = null;
      render();

      function sendSnapshot() {
        return ensureTokenReady().then(function (token) {
          return global.LyctBookingApi.submit(Object.assign({}, payload, { formToken: token }));
        });
      }

      sendSnapshot()
        .catch(function (err) {
          if (!err || err.status !== 400 || err.code !== 'FORM_TOKEN_INVALID') throw err;
          return fetchToken().then(sendSnapshot);
        })
        .then(function (res) {
          state.submitting = false;
          var conf = {
            requestId: payload.clientRequestId,
            bookingNo: res.bookingNo,
            viewToken: res.viewToken,
            total: res.total,
            currency: res.currency || 'CNY',
            orderType: payload.orderType,
            useTime: payload.useTime,
            returnTime: payload.returnTime,
            originAddress: payload.origin.address,
            originNameEn: payload.origin.nameEn,
            destNameEn: payload.dest && payload.dest.nameEn,
            passengerCount: payload.passengerCount,
            luggageCount: payload.luggageCount,
            originCity: payload.origin.city,
            destCity: payload.dest && payload.dest.city,
            destAddress: payload.dest ? payload.dest.address : '',
            vehicleName: vehicleName,
            charterHours: payload.charterHours,
            crossBorderShortLead: v.crossBorderShortLead,
            crossBorderMinLeadWorkdays: v.crossBorderMinLeadWorkdays,
            feeNote: v.feeNote,
            hasBookingEmail: Boolean((payload.booker || payload.passenger).email),
          };
          state.confirmed = conf;
          global.LyctTripLinks.remember(conf);
          try { sessionStorage.removeItem(PROGRESS_KEY); } catch (_) {}
          try {
            sessionStorage.setItem(CONFIRMED_KEY, JSON.stringify(conf));
            sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state.draft));
          } catch (_) {}
          var mock = global.LyctBookingApi.getMockMode();
          try {
            global.history.replaceState(null, '', global.location.pathname +
              (mock ? '?mock=' + encodeURIComponent(mock) : '') + '#confirmed');
          } catch (_) { global.location.hash = 'confirmed'; }
          global.scrollTo({ top: 0, behavior: 'instant' });
          if (!mock && !payload.hpField.trim() && global.LyctTracking && typeof global.LyctTracking.reportBookingSubmit === 'function') {
            global.LyctTracking.reportBookingSubmit({ bookingNo: res.bookingNo });
          }
          render();
        })
        .catch(function (err) {
          if (err && err.status === 409 && err.code === 'REQUEST_ALREADY_USED') {
            state.submitting = false;
            state.requestAlreadyUsed = true;
            try { sessionStorage.setItem(USED_REQUEST_KEY, state.clientRequestId); } catch (_) {}
            render();
            root.querySelector('h1').focus();
            return;
          }
          // 409 PRICE_CHANGED (bidirectional)
          if (err && err.status === 409 && err.code === 'PRICE_CHANGED') {
            state.submitting = false;
            state.priceModal = {
              status: (err.payload && err.payload.status) || (err.payload && err.payload.total != null ? 'ok' : 'pending_quote'),
              total: err.payload ? err.payload.total : null,
            };
            render();
            return;
          }
          state.submitting = false;
          if (err && err.status === 400 && err.code === 'FORM_TOKEN_INVALID') {
            state.submitError = esc(t('This page has expired. Please refresh and try again.', '页面已过期，请刷新后重试。'));
          } else if (err && err.status === 400 && err.code === 'LEAD_TIME') {
            var hrs = (err.payload && err.payload.minLeadHours) || state.minLeadHours;
            state.submitError = esc(t('Pickup time must be at least ' + hrs + ' hours from now.', '用车时间至少需提前 ' + hrs + ' 小时。'));
          } else if (err && err.status === 400 && err.code === 'TOO_MANY_PENDING') {
            state.submitError = esc(t('The booking limit has been reached. Contact our concierge to check an existing request or arrange another ride.', '已达到预约数量上限，请联系客服查询已有预约或安排其他行程。'));
          } else if (err && err.status === 400 && err.code === 'BOOKING_EMAIL_REQUIRED') {
            state.submitError = esc(t('Enter the email address for your trip details.', '请填写接收行程详情的邮箱。'));
          } else if (err && err.status === 400 && err.code === 'CAPACITY_EXCEEDED') {
            state.submitError = esc(t('Choose a larger vehicle for your passengers and luggage.', '当前车型容纳不下乘客或行李，请改选更大的车型。'));
          } else if (err && err.status === 400) {
            var detail = err.payload && err.payload.message;
            if (Array.isArray(detail)) detail = detail.join('、');
            state.submitError = esc(t('Check your booking details and submit again.', '提交的信息有误。' + (typeof detail === 'string' ? detail : '请检查后再试。')));
          } else if (err && err.status === 0) {
            state.submitError = esc(t('Network unavailable. Your details are saved. Please try again.', '网络异常，已保留填写内容，请重试。'));
          } else {
            state.submitError = esc(t('We can’t submit your request right now. Please contact our concierge.', '暂时无法提交，请联系客服。'));
          }
          render();
        });
    }

    var mo = new MutationObserver(function () {
      if (state.submitting) return;
      if (state.confirmed || state.requestAlreadyUsed) render();
      else loadQuote();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    // Native pinch zoom changes the visual viewport without changing layout width.
    // Re-evaluate only the selected photograph once the gesture settles.
    var zoomTimer;
    function scheduleStageZoom() {
      global.clearTimeout(zoomTimer);
      zoomTimer = global.setTimeout(syncStageZoom, 140);
    }
    global.addEventListener('resize', scheduleStageZoom);
    if (global.visualViewport) global.visualViewport.addEventListener('resize', scheduleStageZoom);
    global.addEventListener('pageshow', function (event) {
      if (event.persisted) global.location.reload();
    });

    if (state.confirmed || state.requestAlreadyUsed) render();
    else loadQuote();
    refreshRates();
    global.setInterval(refreshRates, fx.refreshInterval);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
