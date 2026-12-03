/* The selected site language determines the public concierge channel. */
(function (global) {
  'use strict';
  var phone = '+86 158 2291 8415';
  var digits = phone.replace(/\D/g, '');
  var wechatUrl = 'https://work.weixin.qq.com/kfid/kfcbf7e794194544e2e';

  function channel(message) {
    if (/^(zh|cn)/i.test(document.documentElement.lang)) {
      return { kind: 'wechat', name: '微信客服', url: wechatUrl, iconUrl: '/assets/booking/wechat-brand.svg' };
    }
    return { kind: 'whatsapp', name: 'WhatsApp', url: 'https://wa.me/' + digits +
      (message ? '?text=' + encodeURIComponent(message) : ''), iconUrl: '/assets/booking/whatsapp-brand.svg' };
  }

  global.LyctSupport = { phone: phone, tel: 'tel:+' + digits, channel: channel };
})(window);
