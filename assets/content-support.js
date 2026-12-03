/* Contact links on the company's service and information pages. */
(function () {
  'use strict';

  var links = document.querySelectorAll('[data-support-chat]');
  if (!links.length || !window.LyctSupport) return;

  function syncLinks() {
    var channel = window.LyctSupport.channel();
    links.forEach(function (link) {
      link.href = channel.url;
      link.querySelector('[data-support-name]').textContent = channel.name;
      var icon = link.querySelector('[data-support-icon]');
      icon.src = channel.iconUrl;
      icon.hidden = false;
    });
  }

  syncLinks();
  new MutationObserver(syncLinks).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang']
  });
})();
