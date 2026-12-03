(opts) => {
  const cn = /^zh|^cn/i.test(document.documentElement.lang);
  const T = (en, zh) => cn ? zh : en;
  const icon = { user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5"/></svg>',
    bag:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M9 20v1M15 20v1"/></svg>',
    chev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>' };
  // Stage text
  document.querySelectorAll('.bk-tier-picker button').forEach(b => { b.textContent = b.textContent.replace(/^\d+-Seat\s+/, '').replace(/^\d+\s*座/, ''); });
  const model = document.querySelector('.bk-stage-model'); if (model) model.textContent = T(model.textContent + ' or similar', model.textContent + ' 或同级');
  const chips = document.querySelectorAll('.bk-info-chip');
  chips.forEach(c => { const n = (c.textContent.match(/\d+/) || [''])[0]; const svg = c.querySelector('svg').outerHTML; c.setAttribute('aria-label', c.textContent.trim()); c.innerHTML = svg + n; });
  const lbl = document.querySelector('.bk-stage-price-lbl'); if (lbl) lbl.textContent = T('Estimated', '预估价');
  // Right panel
  const name = document.querySelector('.bk-selected-name').textContent, fare = document.querySelector('.bk-selected-price').textContent;
  const submit = document.querySelector('#bk-submit-form button[type=submit]');
  const sum = document.createElement('div'); sum.className = 'p-summary';
  sum.innerHTML = '<div><b>' + name + '</b><span>' + T('Estimate · final price confirmed by our concierge · no online payment', '预估价 · 以客服确认为准 · 无需在线付款') + '</span></div><strong>' + fare + '</strong>';
  submit.parentNode.insertBefore(sum, submit);
  // Phone fields
  document.querySelectorAll('.bk-phone-row').forEach((row, i) => {
    const wrap = document.createElement('div'); wrap.className = 'p-phone' + (opts.picker && i === 0 ? ' is-focus' : '');
    wrap.innerHTML = '<button type="button" class="p-code"><small>CN</small>+86' + icon.chev + '</button><span class="p-div"></span><input class="p-num" placeholder="' + T('138 0013 8000', '138 0013 8000') + '">';
    if (opts.picker && i === 0) {
      const rows = (list, on) => list.map(r => '<li' + (r[0] === on ? ' class="on"' : '') + '><i>' + r[0] + '</i>' + T(r[1], r[2]) + '<em>' + r[3] + '</em></li>').join('');
      const common = [['CN', 'China mainland', '中国大陆', '+86'], ['HK', 'Hong Kong, China', '中国香港', '+852'], ['MO', 'Macao, China', '中国澳门', '+853'], ['TW', 'Taiwan, China', '中国台湾', '+886'], ['US', 'United States', '美国', '+1'], ['GB', 'United Kingdom', '英国', '+44']];
      const found = [['DE', 'Germany', '德国', '+49'], ['DK', 'Denmark', '丹麦', '+45'], ['DZ', 'Algeria', '阿尔及利亚', '+213']];
      const q = opts.picker === 'search';
      wrap.insertAdjacentHTML('beforeend', '<div class="p-panel"><input class="p-search" value="' + (q ? T('ger', '德') : '') + '" placeholder="' + T('Search country, region or code', '搜索国家、地区或区号') + '">' +
        (q ? '<ul class="p-list">' + rows(found.slice(0, cn ? 1 : 1)) + '</ul><div class="p-hint">' + T('Tip: you can also type or paste a number starting with +', '也可以直接在号码框输入或粘贴以 + 开头的号码') + '</div>'
           : '<div class="p-group">' + T('Common', '常用') + '</div><ul class="p-list">' + rows(common, 'CN') + '</ul><div class="p-group">' + T('All · A–Z', '全部 · 按字母') + '</div><ul class="p-list">' + rows([['AF', 'Afghanistan', '阿富汗', '+93'], ['AL', 'Albania', '阿尔巴尼亚', '+355']]) + '</ul>') + '</div>');
    }
    row.replaceWith(wrap);
  });
  // Steppers
  const pass = document.querySelector('[data-f="passengerCount"]'), bags = document.querySelector('[data-f="luggageCount"]');
  if (pass && bags) {
    const holder = pass.closest('.ly-field').parentElement;
    const step = (ic, label, v, max) => '<div><div class="p-step-l">' + ic + label + '</div><div class="p-step"><button type="button" aria-label="−"' + (v <= 1 ? ' disabled' : '') + '>−</button><output>' + v + '</output><button type="button" aria-label="+">+</button></div></div>';
    const box = document.createElement('div'); box.className = 'p-steps'; box.style.marginBottom = '18px';
    var cap = [...document.querySelectorAll('.bk-info-chip')].map(c => (c.getAttribute('aria-label').match(/\d+/) || [''])[0]);
    box.innerHTML = step(icon.user, T('Passengers', '乘客'), 2) + step(icon.bag, T('Luggage', '行李'), 2) + '<div class="p-cap">' + T('This vehicle takes up to ' + cap[0] + ' passengers and ' + cap[1] + ' bags', '此车型最多 ' + cap[0] + ' 位乘客、' + cap[1] + ' 件行李') + '</div>';
    holder.replaceWith(box);
  }
}
