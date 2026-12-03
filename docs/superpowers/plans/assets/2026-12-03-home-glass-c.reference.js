(function(){function apply(){document.querySelectorAll('.home-hero__dock .bw-glass-bar').forEach(function(b){b.classList.add('bw-glass-bar--light')});}
new MutationObserver(apply).observe(document.documentElement,{subtree:true,childList:true});document.addEventListener('DOMContentLoaded',apply);})();
