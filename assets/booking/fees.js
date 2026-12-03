/**
 * Lyctrides Booking Fee Lines Formatter (assets/booking/fees.js)
 * Ported display semantics from:
 *   lyctrides-platform/apps/miniprogram-client/src/pages/vehicle-select/fee-lines.ts
 *   (commit 8f20a9b)
 *
 * IMPORTANT: Frontend NEVER calculates, modifies, or sums prices.
 * This module only formats the server-returned `feeLines`, `feesExcluded`, and `borderNote`.
 */
(function (global) {
  'use strict';

  var UNLIMITED_KM = 999;

  function formatAmount(amount) {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
    if (Number.isInteger(amount)) return amount.toLocaleString('en-US');
    return amount.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }

  function formatCurrency(amount, currency) {
    var sym = currency === 'HKD' ? 'HK$' : currency === 'USD' ? '$' : '¥';
    return sym + formatAmount(amount);
  }

  function formatLineLabel(line, lang) {
    var isZh = lang === 'cn' || (lang && lang.indexOf('zh') === 0);
    var p = line && line.param ? line.param : {};
    switch (line.kind) {
      case 'flat':
        return {
          title: isZh ? '一口价' : 'Flat rate',
          detail: p.type === 'route' ? (p.origin || '—') + ' → ' + (p.dest || '—') : '',
        };
      case 'charter': {
        var parts = [];
        if (p.hours != null) parts.push(isZh ? p.hours + ' 小时' : p.hours + ' hrs');
        if (p.km != null && p.km < UNLIMITED_KM) parts.push(isZh ? '含 ' + p.km + ' 公里' : 'incl. ' + p.km + ' km');
        return {
          title: isZh ? '包车费' : 'Charter fare',
          detail: parts.join(' · '),
        };
      }
      case 'overage':
        return {
          title: isZh ? '超程费' : 'Extra distance',
          detail: p.km != null ? (isZh ? '超出约 ' + p.km + ' 公里' : 'approx. +' + p.km + ' km') : '',
        };
      case 'night':
        return {
          title: isZh ? '夜间服务费' : 'Night surcharge',
          detail: isZh ? '23:00–05:00 用车' : '23:00–05:00 service',
        };
      case 'lodging':
        return {
          title: isZh ? '司机食宿费' : 'Chauffeur lodging',
          detail: p.nights ? (isZh ? p.nights + ' 晚' : p.nights + (p.nights > 1 ? ' nights' : ' night')) : '',
        };
      case 'ride':
      default: {
        var detail = '';
        if (p.type === 'route') detail = (p.origin || '—') + ' → ' + (p.dest || '—');
        else if (p.type === 'hours' && p.hours != null) detail = isZh ? '预估约 ' + p.hours + ' 小时' : 'approx. ' + p.hours + ' hrs';
        else if (p.type === 'includedKm' && p.km != null && p.km < UNLIMITED_KM) detail = isZh ? '含 ' + p.km + ' 公里' : 'incl. ' + p.km + ' km';
        return {
          title: isZh ? '基础用车费' : 'Base fare',
          detail: detail,
        };
      }
    }
  }

  function formatFootnotes(vehicle, lang) {
    var isZh = lang === 'cn' || (lang && lang.indexOf('zh') === 0);
    var notes = [];
    if (vehicle && vehicle.borderNote) {
      notes.push(isZh ? '不含口岸费用' : 'Border crossing fees excluded');
    }
    var excluded = (vehicle && Array.isArray(vehicle.feesExcluded)) ? vehicle.feesExcluded : [];
    if (excluded.indexOf('TOLL') !== -1 || excluded.indexOf('PARKING') !== -1) {
      notes.push(isZh ? '不含高速路桥费及停车费' : 'Tolls and parking fees excluded');
    }
    notes.push(isZh ? '最终价格以客服确认为准' : 'Final fare confirmed by our concierge');
    return notes;
  }

  global.LyctBookingFees = {
    formatAmount: formatAmount,
    formatCurrency: formatCurrency,
    formatLineLabel: formatLineLabel,
    formatFootnotes: formatFootnotes,
  };
})(window);
