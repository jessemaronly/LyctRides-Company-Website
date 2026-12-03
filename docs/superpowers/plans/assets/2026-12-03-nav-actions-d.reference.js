(function(){
var GLOBE='<svg class="ly-nav__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="M2.75 12h18.5"/><path d="M12 2.75c2.45 2.55 3.7 5.63 3.7 9.25s-1.25 6.7-3.7 9.25c-2.45-2.55-3.7-5.63-3.7-9.25S9.55 5.3 12 2.75z"/></svg>';
var USER='<svg class="ly-nav__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><circle cx="12" cy="10" r="3.1"/><path d="M6.4 18.3c1.35-2.05 3.3-3.1 5.6-3.1s4.25 1.05 5.6 3.1"/></svg>';
function apply(){
  var l=document.querySelector('.ly-nav__actions .ly-nav__lang');
  if(l&&!l.dataset.d){l.dataset.d=1;l.innerHTML=GLOBE+'<span class="ly-nav__lang-opt" data-l="en">EN</span><span class="ly-nav__lang-sep" aria-hidden="true">/</span><span class="ly-nav__lang-opt" data-l="cn" lang="zh-CN">中文</span>';}
  var a=document.querySelector('.ly-nav__actions .ly-nav__login');
  if(a&&!a.dataset.d){a.dataset.d=1;a.classList.remove('ly-btn','ly-btn--secondary','ly-btn--sm');a.innerHTML=USER+'<span class="ly-nav__login-text">'+a.innerHTML.trim()+'</span>';a.setAttribute('aria-label','');a.removeAttribute('aria-label');}
}
document.addEventListener('DOMContentLoaded',apply);if(document.readyState!=='loading')apply();
})();
