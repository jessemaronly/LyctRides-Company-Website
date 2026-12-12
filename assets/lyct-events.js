/*
 * LyctRides — Google Ads 转化跟踪
 *
 * 背景：账户此前唯一的转化动作 "Submit lead form" 实际定义为「访问了以
 * www.lyctai.com/contact.html 开头的页面」——跟的是浏览联系页，不是真的提交表单。
 * 本文件记录预约需求、联系表单及联络点击。确认行程与实际到账由后台核对。
 *
 * 依赖：广告统计单独同意后，由公共脚本 ad-consent.js 加载 gtag。
 * 若 gtag 未就绪（广告拦截插件、脚本加载失败），所有函数静默降级，不影响页面功能。
 */
(function (window, document) {
  'use strict';

  var ADS_ID = 'AW-18319511179';

  /*
   * Google Ads 转化操作的 label（send_to 里斜杠后面那串）。
   *   新增时：Google Ads → 目标 → 转化 → 创建转化操作 → 网站 →「手动（添加代码）」
   *   ⚠️ 务必选「手动」而不是「自动」——自动模式会让 Google 自己猜转化条件，
   *   账户原来那个"跟踪访问 contact.html 页面"的假转化就是这么来的。
   *   建好后在「查看事件代码段」里取 send_to: 'AW-18319511179/xxxx' 的 xxxx。
   *
   * label 为空时：该动作只 push 到 dataLayer（便于日后接 GA4/GTM），不调 gtag，
   * 不会产生错误，也不会误报转化。
   */
  var LABELS = {
    // 「Contact Form Submit」· 2026-07-21 建 · 类别=提交潜在客户表单 · 计数=仅一次
    leadForm: 'wXdTCKHogdQcEIudtp9E',
    bookingSubmit: '', // 「Booking Request Submitted」线索操作，使用独立 label
    phone: '',      // 点击电话号码 —— 待建转化操作后填
    email: '',      // 点击邮箱地址 —— 待建转化操作后填
  };
  var reportedBookings = new Set();

  function report(key, reference) {
    if (!window.LyctAdConsent || !window.LyctAdConsent.granted()) return;

    if (key === 'bookingSubmit') {
      // A retry can receive the same booking number after a reload.
      var storageKey = 'lyct-ad-booking:' + reference;
      if (reportedBookings.has(reference)) return;
      try {
        if (window.sessionStorage.getItem(storageKey)) return;
        window.sessionStorage.setItem(storageKey, '1');
      } catch (_) { /* Keep in-page deduplication when storage is blocked. */ }
      reportedBookings.add(reference);
    }

    var label = LABELS[key];
    var event = { event: 'lyct_' + key };
    if (reference) event.transaction_id = reference;

    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(event);
      if (!label || typeof window.gtag !== 'function') return;
      var conversion = { send_to: ADS_ID + '/' + label };
      if (reference) conversion.transaction_id = reference;
      window.gtag('event', 'conversion', conversion);
    } catch (_) { /* Tracking must never affect booking or enquiry submission. */ }
  }

  /**
   * 表单提交成功后调用。由 contact.html 在 fetch 成功回调里触发。
   * @param {object} [data] 后端返回体，含 leadNo 时用作 transaction_id 去重
   */
  function reportLeadForm(data) {
    report('leadForm', data && data.leadNo ? String(data.leadNo) : undefined);
  }

  /**
   * 官网散客预约提交成功后调用。由 booking.html 在 submit 成功回调里触发。
   * @param {object} [data] 后端返回体，含 bookingNo 时用作 transaction_id 去重
   */
  function reportBookingSubmit(data) {
    var reference = data && data.bookingNo;
    if (typeof reference !== 'string' || !/^WEB\d{12}$/.test(reference)) return;
    report('bookingSubmit', reference);
  }

  /*
   * 全站自动绑定：点击电话 / 邮箱也是真实的询盘意图，一并上报。
   * 用事件委托挂在 document 上，动态插入的链接同样生效。
   */
  function bindContactClicks() {
    document.addEventListener(
      'click',
      function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        var href = (a.getAttribute('href') || '').toLowerCase();
        if (href.indexOf('tel:') === 0) report('phone');
        else if (href.indexOf('mailto:') === 0) report('email');
      },
      true
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindContactClicks);
  } else {
    bindContactClicks();
  }

  // 暴露给页面内联脚本调用
  window.LyctTracking = {
    reportLeadForm: reportLeadForm,
    reportBookingSubmit: reportBookingSubmit,
  };
})(window, document);
