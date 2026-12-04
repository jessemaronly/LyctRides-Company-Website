(function () {
  'use strict';
  var links = window.LyctTripLinks;
  var root = document.getElementById('trip-content');
  var lang = navigator.language || 'en';
  try { lang = localStorage.getItem('lyct-lang') || lang; } catch (_) {}
  var zh = /^(zh|cn)/i.test(lang);
  var sequence = 0, trip = null, phase = 'list';
  var refreshingToken = null, lastRequestAt = 0, refreshFailed = false;
  var FOREGROUND_REFRESH_INTERVAL = 8000;
  var cities = new Map();
  var serviceNames = {
    AIRPORT_PICKUP_DOMESTIC: ['Domestic airport pickup', '国内接机'], AIRPORT_PICKUP_INTL: ['International airport pickup', '国际接机'],
    AIRPORT_DROPOFF_DOMESTIC: ['Domestic airport drop-off', '国内送机'], AIRPORT_DROPOFF_INTL: ['International airport drop-off', '国际送机'],
    CITY_TRIP: ['City ride', '市内用车'], HALF_DAY_CHARTER: ['Half-day charter', '半日包车'],
    FULL_DAY_CHARTER: ['Full-day charter', '全日包车'], INTERCITY_TRIP: ['Intercity ride', '跨城用车']
  };
  var vehicleNames = {
    COMFORT_SEDAN: ['Comfort sedan','舒适型轿车'], ELITE_SEDAN_5: ['Elite sedan','精英级轿车'], LUXURY_SEDAN_5: ['Luxury sedan','豪华级轿车'],
    BUSINESS_MPV_7: ['Business MPV','商务级 MPV'], GREEN_MPV_7: ['Electric MPV','新能源 MPV'], PREMIUM_MPV_7: ['Executive MPV','尊享级 MPV'],
    LUXURY_MPV_7: ['Luxury MPV','豪华级 MPV'], EXECUTIVE_BUS_19: ['Executive minibus','行政巴士']
  };
  var states = {
    RECEIVED: ['Request received', '预约已收到'], PRICING: ['Preparing your quote', '正在核价'],
    QUOTED_PENDING: ['Quote ready to confirm', '报价已出，待您确认'], QUOTE_REJECTED: ['Quote declined', '已回绝本次报价'],
    QUOTE_EXPIRED: ['Quote expired', '本次报价已过期'], CONFIRMED: ['Quote accepted · booking in progress', '报价已确认，待建单'],
    CONVERTED: ['Ride booked', '已建单'], CLOSED: ['Request closed', '预约已关闭']
  };
  var orderStates = {
    PENDING: ['Order awaiting confirmation', '订单待确认'], CONFIRMED: ['Ride booked', '已建单'], ASSIGNED: ['Dispatch confirmed', '已派单'],
    IN_PROGRESS: ['Ride in progress', '行程进行中'], COMPLETED: ['Ride completed', '行程已完成'], CANCELLED: ['Ride cancelled', '行程已取消']
  };
  function t(en, cn) { return zh ? cn : en; }
  function refreshMessage() {
    return refreshFailed ? t('Couldn’t refresh. Showing the last available trip details.', '未能刷新，当前显示上次查询的行程。') : '';
  }
  function node(tag, value, cls) {
    var el = document.createElement(tag);
    if (value != null) el.textContent = value;
    if (cls) el.className = cls;
    return el;
  }
  function link(text, href, cls) { var a = node('a', text, cls); a.href = href; return a; }
  function button(text, fn, cls) { var b = node('button', text, cls || 'trip-link'); b.type = 'button'; b.onclick = fn; return b; }
  function money(obj) {
    if (!obj || obj.total == null || !Number.isFinite(Number(obj.total))) return '';
    return new Intl.NumberFormat(zh ? 'zh-CN' : 'en-GB', {style:'currency', currency:obj.currency || 'CNY'}).format(obj.total);
  }
  function contacts(ref, replyToQuote) {
    var group = node('section', null, 'trip-contact');
    var title = replyToQuote ? t('Reply to this quote', '回复本次报价') :
      ref ? t('Contact the concierge', '联系出行客服') : t('Find a booking', '找回预约');
    if (replyToQuote) group.setAttribute('aria-label', title);
    else group.append(node('h2', title));
    var bar = node('div', null, 'trip-actions');
    var subject = ref ? t('Booking ', '预约 ') + ref : t('Find my booking', '找回我的预约');
    var message = replyToQuote ? t('Hello, I am replying to the quote of ', '您好，我想回复金额为 ') + money(trip.quote) +
      t(' for booking ', ' 的报价，预约编号 ') + ref + t('.', '。') :
      ref ? t('Hello, I have a question about booking ', '您好，我想咨询预约 ') + ref :
      t('Hello, could you help me find my booking?', '您好，请帮我找回预约。');
    var channel = window.LyctBookingConcierge.chat({ref:ref, message:message});
    var chat = link('', channel.url, 'bk-icon-button');
    chat.target = '_blank'; chat.rel = 'noopener noreferrer';
    var chatLabel = t('Contact us on WhatsApp', '微信联系客服');
    if (replyToQuote) {
      chatLabel = t('Reply to the quote on WhatsApp', '通过微信客服回复报价');
      chat.classList.add('trip-primary');
    }
    chat.setAttribute('aria-label', chatLabel); chat.title = chatLabel;
    chat.innerHTML = window.LyctBookingConcierge.chatIcon(channel);
    if (replyToQuote) chat.append(node('span', t('Reply to quote', '回复报价')));
    bar.append(chat, links.iconControl(link('', window.LyctBookingConcierge.tel), 'phone', t('Call the concierge', '致电客服')),
      links.iconControl(link('', 'mailto:' + window.LyctBookingConcierge.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(message)), 'email', t('Email the concierge', '邮件联系客服')));
    group.append(bar);
    return group;
  }
  function recentTrips() {
    root.append(node('h1', t('My trips', '我的行程')));
    var rows = links.recent();
    if (!rows.length) {
      root.append(node('p', t('No trips saved on this device. Open your private trip link, or contact the concierge below.', '这台设备上还没有行程。您可以打开专属行程链接，或通过下方渠道联系客服。')), contacts());
      return;
    }
    var ul = node('ul', null, 'trip-list');
    rows.forEach(function (row) {
      var li = node('li');
      li.append(link((window.LyctBookingWidget.formatJourneyTime(row.useTime) || t('View trip', '查看行程')) + ' · ' + row.ref, links.url(row.token)),
        links.iconControl(button('', function () {
          links.forget(row.ref); render();
          var next = root.querySelector('.trip-list a, .trip-contact a');
          if (next) next.focus();
        }, 'trip-remove'), 'remove', t('Forget', '移除') + ' ' + row.ref));
      ul.append(li);
    });
    root.append(ul, node('p', t('Removing a trip here only clears it from this device.', '移除只清除本机记录。')), contacts());
  }
  function row(dl, label, value, className) {
    if (value == null || value === '') return;
    var div = node('div', null, className ? 'trip-row ' + className : 'trip-row');
    div.append(node('dt', label), value instanceof HTMLElement ? value : node('dd', value));
    dl.append(div);
  }
  function shareActions() {
    var bar = node('div', null, 'trip-actions trip-tools');
    var refresh = links.iconControl(button('', function () { load(); }, 'trip-refresh'), 'refresh', t('Refresh status', '刷新进度'));
    refresh.dataset.tripAction = 'refresh';
    bar.append(refresh, links.shareButton(location.hash.slice(1), zh, 'bk-icon-button'));
    if (!links.recent().some(function (row) { return row.token === location.hash.slice(1); })) {
      var save = links.iconControl(button('', function () {
        var ok = links.remember(trip);
        var message = ok ? t('Saved on this device', '已保存到本机') : ok === null
          ? t('The 30-day saving period for this trip has ended.', '本次行程的 30 天本机保存期限已结束。')
          : t('Device storage unavailable. Save your trip link instead.', '无法保存到本机，请保存行程链接。');
        status.textContent = message;
        if (ok) links.iconControl(save, 'check', message);
        if (ok !== false) { save.setAttribute('aria-disabled', 'true'); save.onclick = null; }
      }, 'trip-save'), 'save', t('Save trip on this device', '保存行程到本机'));
      save.dataset.tripAction = 'save';
      var status = node('span', '', 'trip-feedback'); status.setAttribute('role', 'status');
      bar.append(save, status);
    }
    return bar;
  }
  function render() {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    document.title = t('My trips', '我的行程') + ' · LyctRides';
    document.getElementById('trip-language').textContent = zh ? 'English' : '中文';
    document.getElementById('trip-logo').setAttribute('src', '/assets/brand/nav-' + (zh ? 'cn' : 'en') + '-color.svg');
    var previous = root.contains(document.activeElement) ? document.activeElement.dataset.tripAction : null;
    root.setAttribute('aria-busy', String(phase === 'loading'));
    root.replaceChildren();
    if (phase === 'list') recentTrips();
    else if (phase === 'loading') root.append(node('p', t('Loading your trip…', '正在查询行程…')));
    else if (phase === 'error' || phase === 'missing') {
      root.append(node('h1', phase === 'missing' ? t('Trip link unavailable', '行程链接已失效') : t('Couldn’t load your trip', '暂时无法查询')),
        node('p', phase === 'missing' ? t('Check the link or contact the concierge for help.', '请检查链接，或联系客服找回行程。') : t('Please try again in a moment.', '请稍后再试。')));
      if (phase === 'error') root.append(button(t('Try again', '重试'), load));
      root.append(contacts());
    } else {
      var state = (trip.order && orderStates[trip.order.state]) || states[trip.state];
      var top = node('div', null, 'trip-topline');
      top.append(node('div', trip.bookingNo, 'trip-ref'), shareActions());
      var feedback = node('p', refreshMessage(), 'trip-feedback');
      feedback.dataset.refreshMessage = ''; feedback.setAttribute('role', 'status');
      root.append(top, feedback, node('h1', state ? state[zh ? 1 : 0] : t('Trip details', '行程详情')));
      var dl = node('dl');
      row(dl, t('Pickup', '用车时间'), window.LyctBookingWidget.formatJourneyTime(trip.useTime, trip.originCity));
      row(dl, t('Return', '返程时间'), window.LyctBookingWidget.formatJourneyTime(trip.returnTime, trip.destCity));
      function city(name) {
        var item = name && (cities.get(name) || cities.get(name.replace(/市$/, '')));
        return item ? (zh ? item.zh : item.en) : name;
      }
      var service = serviceNames[trip.orderType], vehicle = vehicleNames[trip.vehicleType];
      row(dl, t('Service', '用车服务'), service && service[zh ? 1 : 0]);
      row(dl, t('Vehicle', '车型'), vehicle && vehicle[zh ? 1 : 0]);
      var origin = city(trip.originCity), dest = city(trip.destCity);
      row(dl, t('Service area', '用车城市'), [origin, dest !== origin && dest].filter(Boolean).join(' → '));
      function addressRow(label, address, nameEn, cityName) {
        if (!address) return;
        var detail = window.LyctBookingPlaces.display({address: address, nameEn: nameEn},
          window.LyctBookingPlaces.containsChinese(cityName) ? label : cityName || label, zh);
        var dd = node('dd', detail.label);
        if (detail.driverAddress) {
          var hint = node('small', 'Chinese address (for your driver) ', 'trip-driver-address');
          var addressText = node('span', detail.driverAddress);
          addressText.lang = 'zh-CN';
          hint.append(addressText);
          dd.append(hint);
        }
        row(dl, label, dd);
      }
      addressRow(t('Pickup location', '上车地点'), trip.originAddress, trip.originNameEn, origin);
      addressRow(t('Drop-off location', '下车地点'), trip.destAddress, trip.destNameEn, dest);
      var initialVehicle = trip.estimate && trip.estimate.vehicleType !== trip.vehicleType && vehicleNames[trip.estimate.vehicleType];
      var estimateLabel = t('Initial estimate', '提交时预估价') + (initialVehicle ? ' · ' + initialVehicle[zh ? 1 : 0] : '');
      row(dl, estimateLabel, money(trip.estimate) || t('Manual quote', '需人工报价'));
      if (trip.quote) {
        var label = trip.state === 'QUOTE_EXPIRED' ? t('Expired quote', '已过期报价') :
          trip.state === 'QUOTE_REJECTED' ? t('Declined quote', '已回绝报价') : t('Concierge quote', '客服报价');
        row(dl, label, money(trip.quote), 'trip-fare');
        row(dl, t('Quote valid until', '报价有效期'), window.LyctBookingWidget.formatJourneyTime(trip.quote.expiresAt, trip.originCity));
      }
      if (trip.order) row(dl, t('Order reference', '订单编号'), trip.order.publicNo);
      root.append(dl, contacts(trip.bookingNo, trip.state === 'QUOTED_PENDING' && trip.quote),
        node('p', t('Only share this private link with people who need to see this trip.', '请仅将专属链接分享给需要查看本次行程的人。'), 'trip-note'));
    }
    if (phase !== 'list') root.append(link(t('My trips on this device', '本机行程'), '/trip.html', 'trip-link'));
    else root.append(link(t('Book a ride', '预约用车'), t('/book.html', '/zh-cn/book.html'), 'trip-link'));
    if (previous) {
      var focusTarget = Array.from(root.querySelectorAll('[data-trip-action]')).find(function (el) { return el.dataset.tripAction === previous; });
      if (focusTarget) focusTarget.focus({preventScroll:true});
    }
  }
  async function load() {
    var token = location.hash.slice(1);
    if (token && refreshingToken === token) return;
    var current = ++sequence;
    refreshingToken = null;
    var refreshing = phase === 'detail' && trip && trip.viewToken === token;
    if (refreshing) root.setAttribute('aria-busy', 'true');
    else {
      refreshFailed = false;
      trip = null;
      phase = !token ? 'list' : links.valid(token) ? 'loading' : 'missing';
      render();
      if (phase !== 'loading') return;
    }
    refreshingToken = token;
    lastRequestAt = Date.now();
    try {
      var fixture = links.mockTrip(token);
      var res = fixture ? new Response(JSON.stringify(fixture)) : await fetch('/api/public/website-bookings/trip', {method:'POST', credentials:'omit', cache:'no-store',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({viewToken:token})});
      if (current !== sequence) return;
      if (res.status === 404 || res.status === 410) {
        trip = null; refreshFailed = false; phase = 'missing';
      }
      else {
        if (!res.ok) throw new Error('Trip lookup unavailable');
        var data = await res.json();
        if (current !== sequence) return;
        if (!data || !data.bookingNo || !data.state) throw new Error('Unexpected response');
        trip = Object.assign({}, data, {viewToken:token}); refreshFailed = false; phase = 'detail';
      }
    } catch (_) {
      if (current !== sequence) return;
      if (refreshing) {
        refreshFailed = true;
        root.querySelector('[data-refresh-message]').textContent = refreshMessage();
        return;
      }
      phase = 'error';
    } finally {
      if (current === sequence) {
        refreshingToken = null;
        root.setAttribute('aria-busy', 'false');
      }
    }
    render();
  }
  function refreshWhenVisible() {
    if (!document.hidden && links.valid(location.hash.slice(1)) && Date.now() - lastRequestAt >= FOREGROUND_REFRESH_INTERVAL) load();
  }
  document.getElementById('trip-language').onclick = function () {
    zh = !zh; try { localStorage.setItem('lyct-lang', zh ? 'zh-CN' : 'en'); } catch (_) {} render();
  };
  window.addEventListener('hashchange', load);
  window.addEventListener('pageshow', function (event) { if (event.persisted) refreshWhenVisible(); });
  document.addEventListener('visibilitychange', refreshWhenVisible);
  window.LyctBookingWidget.cityDirectory().then(function (result) { cities = result; if (phase === 'detail') render(); });
  load();
})();
