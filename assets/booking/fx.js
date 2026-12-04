/* ECB reference rates for indicative display. Booking prices remain in CNY. */
(function (global) {
  'use strict';

  var endpoint = 'https://data-api.ecb.europa.eu/service/data/EXR/D.USD+HKD+CNY.EUR.SP00.A?lastNObservations=1&format=csvdata';
  var key = 'lyct-ecb-fx-v1';
  var day = 86400000;

  function valid(record) {
    if (!record || !record.rates || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) return false;
    var age = Date.now() - Date.parse(record.date);
    return age >= 0 && age < 7 * day && ['USD', 'HKD', 'CNY'].every(function (code) {
      return Number.isFinite(record.rates[code]) && record.rates[code] > 0;
    });
  }

  function read() {
    try {
      var record = JSON.parse(global.localStorage.getItem(key) || 'null');
      return valid(record) ? record : null;
    } catch (_) { return null; }
  }

  function parse(csv) {
    var rows = csv.trim().split(/\r?\n/).map(function (row) { return row.split(','); });
    var headers = rows.shift();
    var currency = headers.indexOf('CURRENCY');
    var period = headers.indexOf('TIME_PERIOD');
    var value = headers.indexOf('OBS_VALUE');
    var record = { date: '', rates: {}, fetchedAt: Date.now() };
    rows.forEach(function (row) {
      if (record.date && record.date !== row[period]) throw new Error('Mismatched ECB rate dates');
      record.date = row[period];
      record.rates[row[currency]] = Number(row[value]);
    });
    if (!valid(record)) throw new Error('Invalid ECB rates');
    return record;
  }

  function load() {
    var cached = read();
    if (cached && cached.fetchedAt <= Date.now() && Date.now() - cached.fetchedAt < day) {
      return Promise.resolve(cached);
    }
    var controller = new AbortController();
    var timeout = global.setTimeout(function () { controller.abort(); }, 4000);
    return fetch(endpoint, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal })
      .then(function (response) {
        if (!response.ok) throw new Error('ECB rates unavailable');
        return response.text();
      })
      .then(function (csv) {
        var record = parse(csv);
        try { global.localStorage.setItem(key, JSON.stringify(record)); } catch (_) {}
        return record;
      })
      .catch(function () { return valid(cached) ? cached : null; })
      .finally(function () { global.clearTimeout(timeout); });
  }

  function estimate(record, total, hkd) {
    if (!valid(record) || !Number.isFinite(total)) return '';
    function amount(code, symbol) {
      return '≈ ' + symbol + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
        .format(total * record.rates[code] / record.rates.CNY);
    }
    return [amount('USD', 'US$'), hkd && amount('HKD', 'HK$')].filter(Boolean).join(' · ');
  }

  global.LyctBookingFx = { read: read, load: load, estimate: estimate, refreshInterval: day };
})(window);
