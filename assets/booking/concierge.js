/* Public concierge channels verified against the company contact page. */
(function (global) {
  'use strict';

  // The business link encoded in whatsapp-qr.png resolves to this public number.
  var phone = '+86 158 2291 8415';
  var email = 'booking@lyctai.com';
  var tel = 'tel:' + phone.replace(/ /g, '');
  var whatsapp = 'https://wa.me/' + phone.replace(/[^0-9]/g, '');

  function t(en, zh) {
    return /^(zh|cn)/i.test(document.documentElement.lang) ? zh : en;
  }

  function icon(name) {
    return '<svg class="bk-icon" aria-hidden="true" focusable="false"><use href="/assets/booking/icons.svg#' + name + '"></use></svg>';
  }

  function message(context) {
    var lines = [context.ref
      ? t('Hello, I have a question about my booking.', '您好，我想咨询已提交的预约。')
      : t('Hello, could I get a quote for this ride?', '您好，我想咨询这段行程的报价。')];
    function add(label, value) { if (value) lines.push(label + ' · ' + value); }
    add(t('Booking ref', '预约编号'), context.ref);
    add(t('Service', '服务'), context.service);
    var cities = [context.originCity];
    if (context.destCity !== context.originCity) cities.push(context.destCity);
    add(t('City', '城市'), cities.filter(Boolean).join(' → '));
    add(t('Pickup', '出发'), context.pickup);
    add(t('Return', '返程'), context.returnAt);
    add(t('Vehicle', '车型'), context.vehicle);
    function addCount(label, count, min) {
      if (count == null || count === '') return;
      var n = Number(count);
      if (Number.isInteger(n) && n >= min && n <= 60) add(label, String(n));
    }
    addCount(t('Passengers', '乘客人数'), context.passengers, 1);
    addCount(t('Bags', '行李件数'), context.bags, 0);
    return lines.join('\n');
  }

  function whatsAppUrl(context) {
    return whatsapp + '?text=' + encodeURIComponent(context.message || message(context));
  }

  function open(context, trigger) {
    if (document.querySelector('.bk-concierge-dialog[open]')) return;
    var dialog = document.createElement('dialog');
    dialog.className = 'bk-concierge-dialog';
    dialog.setAttribute('aria-labelledby', 'bk-concierge-heading');
    dialog.innerHTML =
      '<header><h2 class="ly-h2" id="bk-concierge-heading">' + t('Contact the concierge', '联系出行客服') + '</h2>' +
      '<button type="button" class="bk-icon-button bk-concierge-close" autofocus title="' + t('Close', '关闭') + '" aria-label="' + t('Close', '关闭') + '">' + icon('close') + '</button></header>' +
      '<div class="bk-concierge-copy-row"><label for="bk-concierge-summary">' + t('Trip summary', '行程摘要') + '</label>' +
      '<span role="status" class="bk-concierge-copy-status"></span>' +
      '<button type="button" class="bk-icon-button" data-copy-trip title="' + t('Copy trip summary', '复制行程摘要') + '" aria-label="' + t('Copy trip summary', '复制行程摘要') + '">' + icon('copy') + '</button></div>' +
      '<textarea id="bk-concierge-summary" rows="4" readonly></textarea>' +
      '<div class="bk-concierge-channels">' +
      '<a title="' + t('Call the concierge', '致电客服') + '" aria-label="' + t('Call the concierge', '致电客服') + ' ' + phone + '" href="' + tel + '">' + icon('phone') + '<span>' + phone + '</span></a>' +
      '<a data-chat-email title="' + t('Email the concierge', '发送咨询邮件') + '" aria-label="' + t('Email the concierge', '发送咨询邮件') + ' ' + email + '">' + icon('email') + '<span>' + email + '</span></a></div>';

    var summary = dialog.querySelector('textarea');
    var text = message(context);
    summary.value = text;
    dialog.querySelector('[data-chat-email]').href = 'mailto:' + email + '?subject=' +
      encodeURIComponent(t('Ride enquiry', '用车咨询')) + '&body=' + encodeURIComponent(text);

    dialog.querySelector('[data-copy-trip]').addEventListener('click', async function () {
      var status = dialog.querySelector('[role="status"]');
      try {
        await navigator.clipboard.writeText(text);
      } catch (_) {
        summary.focus();
        summary.select();
        if (!document.execCommand('copy')) {
          status.textContent = t('Select and copy the text above.', '请选中上方内容后复制。');
          return;
        }
      }
      status.textContent = t('Copied', '已复制');
      dialog.querySelector('[data-copy-trip]').innerHTML = icon('check');
    });
    dialog.querySelector('.bk-concierge-close').addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (event) {
      if (event.target !== dialog) return;
      var box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener('close', function () {
      dialog.remove();
      if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    });
    document.body.appendChild(dialog);
    dialog.showModal();
    summary.style.height = Math.min(summary.scrollHeight + 2, 176) + 'px';
  }

  global.LyctBookingConcierge = { phone: phone, tel: tel, email: email, open: open, whatsAppUrl: whatsAppUrl, icon: icon };
})(window);
