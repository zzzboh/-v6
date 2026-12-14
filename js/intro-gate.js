/* 开场动画门控：本标签页会话首次进入任意页面时，先跳转到根目录 intro.html 播放推窗动画，
   动画结束后按 from 参数返回原页面。会话标记由 intro.html 写入，本页只读。 */
(function () {
  'use strict';
  try {
    if (sessionStorage.getItem('yc-intro-seen') === '1') return;
    if (/\/intro\.html([?#]|$)/i.test(location.href)) return;
    var script = document.currentScript;
    var src = (script && script.getAttribute('src')) || 'js/intro-gate.js';
    var base = src.replace(/js\/intro-gate\.js.*$/, '');
    location.replace(base + 'intro.html?from=' + encodeURIComponent(location.href));
  } catch (e) { /* sessionStorage 不可用时直接放行 */ }
})();