// Keep content visible when scripting, motion or intersection observation is unavailable.
(function () {
  'use strict';
  var motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  var progress = document.querySelector('.home-progress');
  function updateProgress() {
    if (!motion.matches) return;
    var distance = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = 'scaleX(' + (distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0) + ')';
  }
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress);
  motion.addEventListener('change', updateProgress);
  updateProgress();
  if (!('IntersectionObserver' in window)) return;
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      if (motion.matches) entry.target.classList.add('home-revealed');
    });
  }, { threshold: 0.05 });
  document.querySelectorAll('.home-grid-4, .home-sec__inner > .ly-card').forEach(function (group) {
    var items = group.matches('.ly-card') ? [group] : Array.from(group.children);
    items.forEach(function (item, index) {
      item.style.setProperty('--home-delay', index * 80 + 'ms');
      observer.observe(item);
    });
  });
})();
