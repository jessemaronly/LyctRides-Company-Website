/**
 * Lyctrides Website Booking API Layer + ?mock= Simulator (assets/booking/api.js)
 * Contract source of truth:
 *   lyctrides-platform/docs/superpowers/specs/2026-11-30-website-booking-intake.md §3
 *   docs/superpowers/specs/2026-11-30-brand-refresh-booking.md §5
 */
(function (global) {
  'use strict';

  function getMockMode() {
    try {
      var params = new URLSearchParams(global.location.search);
      var m = params.get('mock');
      var local = ['localhost', '127.0.0.1', '[::1]'].includes(global.location.hostname);
      if (!local) return null;
      try {
        if (m === 'ok' || m === '1') sessionStorage.setItem('lyct-local-booking-preview', 'ok');
        if (m === 'off') sessionStorage.removeItem('lyct-local-booking-preview');
        if (!m) return sessionStorage.getItem('lyct-local-booking-preview');
      } catch (_) { /* An explicit preview URL also works with storage disabled. */ }
      if (m === 'off') return null;
      return m === '1' ? 'ok' : m;
    } catch (_) {
      return null;
    }
  }

  function getLangCode() {
    var l = (document.documentElement.lang || 'en').toLowerCase();
    return l.indexOf('zh') === 0 ? 'cn' : 'en';
  }

  function ApiError(status, payload, message) {
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload || {};
    this.code = (payload && payload.code) || null;
    this.message = message || (payload && payload.message) || ('HTTP ' + status);
  }
  ApiError.prototype = Object.create(Error.prototype);

  // Mock state for multi-step scenarios (price_changed, token_expired, slow_token, dedup by clientRequestId)
  var mockState = {
    submitAttempts: 0,
    lastTokenIssuedAt: 0,
    seq: 0,
    byReqId: {},
  };

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function mockVehicles(mode, req) {
    var isZh = (req && req.lang) === 'cn';
    var isIntercity = req && req.orderType === 'INTERCITY_TRIP';
    var isCharter = req && (req.orderType === 'HALF_DAY_CHARTER' || req.orderType === 'FULL_DAY_CHARTER');
    var isHkMo = req && (
      /香港|澳门|hong kong|macau/i.test((req.origin && req.origin.city) || '') ||
      /香港|澳门|hong kong|macau/i.test((req.dest && req.dest.city) || '')
    );
    var excluded = isIntercity ? ['TOLL', 'PARKING'] : [];

    var list = [
      {
        vehicleType: 'ELITE_SEDAN_5',
        name: isZh ? '5座精英级轿车' : 'Elite Sedan (5-Seat)',
        model: isZh ? '奔驰 E 级或同级' : 'Mercedes-Benz E-Class or similar',
        maxPassengers: 4,
        maxLuggage: 2,
        status: mode === 'pending_to_price' ? 'pending_quote' : 'ok',
        pendingReason: mode === 'pending_to_price' ? 'FAR_FROM_CITY' : null,
        total: mode === 'pending_to_price' ? null : (isCharter ? 1280 : isIntercity ? 1480 : 680),
        currency: 'CNY',
        feeLines: mode === 'pending_to_price' ? [] : [
          isCharter
            ? { kind: 'charter', amount: 1280, param: { type: 'charter', hours: req.orderType === 'FULL_DAY_CHARTER' ? 8 : 4, km: req.orderType === 'FULL_DAY_CHARTER' ? 100 : 50 } }
            : { kind: 'ride', amount: isIntercity ? 1480 : 680, param: { type: 'includedKm', km: isIntercity ? 120 : 40 } },
        ],
        feesExcluded: excluded,
        borderNote: isHkMo,
      },
      {
        vehicleType: 'LUXURY_SEDAN_5',
        name: isZh ? '5座豪华级轿车' : 'Luxury Sedan (5-Seat)',
        model: isZh ? '奔驰 S 级或同级' : 'Mercedes-Benz S-Class or similar',
        maxPassengers: 3,
        maxLuggage: 2,
        status: mode === 'pending' || mode === 'pending_to_price' ? 'pending_quote' : 'ok',
        pendingReason: mode === 'pending' || mode === 'pending_to_price' ? 'FAR_FROM_CITY' : null,
        total: mode === 'pending' || mode === 'pending_to_price' ? null : (isCharter ? 2180 : isIntercity ? 2280 : 1180),
        currency: 'CNY',
        feeLines: mode === 'pending' || mode === 'pending_to_price' ? [] : [
          isCharter
            ? { kind: 'charter', amount: 2180, param: { type: 'charter', hours: req.orderType === 'FULL_DAY_CHARTER' ? 8 : 4, km: req.orderType === 'FULL_DAY_CHARTER' ? 100 : 50 } }
            : { kind: 'ride', amount: isIntercity ? 2280 : 1180, param: { type: 'includedKm', km: isIntercity ? 120 : 40 } },
        ],
        feesExcluded: excluded,
        borderNote: isHkMo,
      },
      {
        vehicleType: 'PREMIUM_MPV_7',
        name: isZh ? '7座尊享级 MPV' : 'Executive MPV (7-Seat)',
        model: isZh ? '奔驰 V 级 / 丰田埃尔法或同级' : 'Mercedes-Benz V-Class / Alphard or similar',
        maxPassengers: 6,
        maxLuggage: 4,
        status: 'ok',
        pendingReason: null,
        total: isCharter ? 1680 : isIntercity ? 1880 : 980,
        currency: 'CNY',
        feeLines: [
          isCharter
            ? { kind: 'charter', amount: 1680, param: { type: 'charter', hours: req.orderType === 'FULL_DAY_CHARTER' ? 8 : 4, km: req.orderType === 'FULL_DAY_CHARTER' ? 100 : 50 } }
            : { kind: 'ride', amount: isIntercity ? 1880 : 980, param: { type: 'includedKm', km: isIntercity ? 120 : 40 } },
        ],
        feesExcluded: excluded,
        borderNote: isHkMo,
      },
      {
        vehicleType: 'EXECUTIVE_BUS_19',
        name: isZh ? '19座行政巴士' : 'Executive Minibus (19-Seat)',
        model: isZh ? '丰田考斯特或同级' : 'Toyota Coaster or similar',
        maxPassengers: 18,
        maxLuggage: 10,
        status: 'pending_quote',
        pendingReason: 'NO_COVERAGE',
        total: null,
        currency: 'CNY',
        feeLines: [],
        feesExcluded: excluded,
        borderNote: isHkMo,
      },
    ];
    // Demo fixtures only. Live availability, prices and inclusions come from the quote API.
    [
      ['COMFORT_SEDAN', 'Comfort Sedan', '舒适型轿车', 'BYD Han L', '比亚迪汉 L', 4, 2, 480, 980, 1180],
      ['BUSINESS_MPV_7', 'Business MPV', '商务级 MPV', 'Buick GL8', '别克 GL8', 6, 4, 780, 1380, 1580],
      ['GREEN_MPV_7', 'Electric MPV', '新能源 MPV', 'Zeekr 009', '极氪 009', 6, 4, 880, 1480, 1680],
      ['LUXURY_MPV_7', 'Luxury MPV', '豪华级 MPV', 'Toyota Alphard', '丰田埃尔法', 6, 4, 1580, 2580, 2880]
    ].forEach(function ([vehicleType, en, zh, modelEn, modelZh, passengers, bags, standard, charter, intercity]) {
      var total = isCharter ? charter : isIntercity ? intercity : standard;
      list.push({ vehicleType: vehicleType, name: isZh ? zh : en, model: isZh ? modelZh : modelEn,
        maxPassengers: passengers, maxLuggage: bags, status: 'ok', pendingReason: null,
        total: total, currency: 'CNY', feeLines: [Object.assign({}, list[2].feeLines[0], { amount: total })],
        feesExcluded: excluded, borderNote: isHkMo });
    });
    return list;
  }

  async function requestJson(url, opts) {
    var res;
    try {
      res = await fetch(url, opts);
    } catch (err) {
      throw new ApiError(0, { code: 'NETWORK_ERROR' }, err && err.message ? err.message : 'Network error');
    }
    var data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = {};
    }
    if (!res.ok) {
      throw new ApiError(res.status, data, (data && data.message) || ('HTTP ' + res.status));
    }
    return data;
  }

  var api = {
    getMockMode: getMockMode,
    ApiError: ApiError,

    async rules() {
      var mock = getMockMode();
      if (mock) {
        await delay(80);
        return { rules: { booking: { minLeadHours: 2, suggestedLeadHours: 4 } } };
      }
      return requestJson('/api/public/client-rates', { method: 'GET', headers: { Accept: 'application/json' } });
    },

    async suggest(keyword, city, signal, displayCity) {
      var mock = getMockMode();
      if (mock) {
        await delay(120);
        var c = city || '广州';
        if (getLangCode() === 'en') {
          var area = displayCity || '';
          return { places: [
            { name: keyword + ' Business District', address: [keyword + ' Plaza', area].filter(Boolean).join(', '), city: c, lat: 23.1291, lng: 113.2644 },
            { name: keyword + ' Hotel', address: [keyword + ' Hotel Lobby', area].filter(Boolean).join(', '), city: c, lat: 23.1185, lng: 113.3212 },
            { name: keyword + ' Station', address: [keyword + ' Station', area].filter(Boolean).join(', '), city: c, lat: 23.1489, lng: 113.3188 }
          ] };
        }
        return {
          places: [
            { name: keyword + '（核心商务区）', address: c + '市中心 ' + keyword + ' 1号', city: c, lat: 23.1291, lng: 113.2644 },
            { name: keyword + ' 酒店', address: c + ' ' + keyword + ' 国际酒店大堂', city: c, lat: 23.1185, lng: 113.3212 },
            { name: keyword + ' 站', address: c + ' ' + keyword + ' 交通枢纽', city: c, lat: 23.1489, lng: 113.3188 },
          ],
        };
      }
      var qs = new URLSearchParams({ keyword: keyword || '', city: city || '', source: 'website' });
      return requestJson('/api/public/client-rates/address-suggestions?' + qs.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: signal,
      });
    },

    async suggestHongKong(keyword, city, signal) {
      if (getMockMode()) return { places: [] };
      var qs = new URLSearchParams({ keyword: keyword || '', city: city || '' });
      return requestJson('/api/public/client-rates/hong-kong-address-suggestions?' + qs.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: signal,
      });
    },

    async formToken() {
      var mock = getMockMode();
      if (mock) {
        await delay(mock === 'slow_token' ? 800 : 60);
        mockState.lastTokenIssuedAt = Date.now();
        return { token: mockState.lastTokenIssuedAt + '.mocktoken00000000000000000000000000000000000000000000000000000000' };
      }
      return requestJson('/api/public/leads/form-token', { method: 'GET', headers: { Accept: 'application/json' } });
    },

    async quote(payload) {
      var mock = getMockMode();
      var body = Object.assign({ lang: getLangCode() }, payload);
      if (mock) {
        if (!body.formToken) throw new ApiError(400, { code: 'FORM_TOKEN_INVALID' }, 'Missing quote token');
        await delay(280);
        if (mock === 'error') {
          throw new ApiError(503, { code: 'SERVICE_UNAVAILABLE' }, 'Mock service unavailable');
        }
        if (mock === 'lead_time') {
          throw new ApiError(400, { code: 'LEAD_TIME', minLeadHours: 2 }, 'Lead time insufficient');
        }
        return {
          minLeadHours: 2,
          estimatedKm: payload.orderType && payload.orderType.indexOf('CHARTER') !== -1 ? null : 31.6,
          vehicles: mockVehicles(mock, body),
        };
      }
      return requestJson('/api/public/website-bookings/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
    },

    async submit(payload) {
      var mock = getMockMode();
      var body = Object.assign({ lang: getLangCode() }, payload);
      if (mock) {
        await delay(220);
        mockState.submitAttempts += 1;

        var reqKey = String(body.clientRequestId || '').toLowerCase();
        // Idempotent replay by clientRequestId (matches platform P1 dedup)
        if (reqKey && mockState.byReqId[reqKey]) {
          return mockState.byReqId[reqKey];
        }

        if (mock === 'error') {
          throw new ApiError(0, { code: 'NETWORK_ERROR' }, 'Mock network error');
        }
        if (mock === 'throttled') {
          throw new ApiError(429, { code: 'THROTTLED' }, 'Too many requests');
        }
        if (mock === 'lead_time') {
          throw new ApiError(400, { code: 'LEAD_TIME', minLeadHours: 2 }, 'Lead time insufficient');
        }
        if (mock === 'too_many') {
          throw new ApiError(400, { code: 'TOO_MANY_PENDING' }, 'Too many pending bookings');
        }
        if (mock === 'price_changed' && mockState.submitAttempts === 1) {
          throw new ApiError(409, { code: 'PRICE_CHANGED', status: 'ok', total: (body.displayedTotal || 680) + 40 }, 'Price changed');
        }
        if (mock === 'price_to_pending' && mockState.submitAttempts === 1) {
          throw new ApiError(409, { code: 'PRICE_CHANGED', status: 'pending_quote', total: null }, 'Now manual quote');
        }
        if (mock === 'pending_to_price' && mockState.submitAttempts === 1) {
          throw new ApiError(409, { code: 'PRICE_CHANGED', status: 'ok', total: 760 }, 'Standard quote available');
        }
        if (mock === 'token_expired') {
          if (mockState.submitAttempts === 1) {
            throw new ApiError(400, { code: 'FORM_TOKEN_INVALID' }, 'Form token expired');
          }
          var elapsed = Date.now() - mockState.lastTokenIssuedAt;
          if (elapsed < 3000) {
            throw new Error('Mock assertion failed: retry waited only ' + elapsed + 'ms (< 3000ms) after re-fetching formToken');
          }
        }
        if (mock === 'slow_token') {
          var elapsedFirst = Date.now() - mockState.lastTokenIssuedAt;
          if (!body.formToken || elapsedFirst < 3000) {
            throw new Error('Mock assertion failed: initial submit waited only ' + elapsedFirst + 'ms (< 3000ms) after slow formToken');
          }
        }

        mockState.seq += 1;
        var today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
        var res = {
          bookingNo: 'WEB' + today + String(mockState.seq).padStart(4, '0'),
          total: body.displayedTotal,
          currency: 'CNY',
        };
        res.viewToken = ('Preview_' + res.bookingNo).padEnd(64, '_');
        if (reqKey) mockState.byReqId[reqKey] = res;
        return res;
      }

      return requestJson('/api/public/website-bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
    },
  };

  global.LyctBookingApi = api;
})(window);
