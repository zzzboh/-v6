/* ============================================================
   p04-photos.js — P04 现场照片选择与压缩（孙俊雯新增）
   用法：表单加 data-photo-form，内含
     <input type="file" accept="image/*" multiple data-photo-input>
     <input type="hidden" name="photos" value="0">   ← 与 p04.js 的 photosOf() 兼容
     <div data-photo-preview></div>
   选择后自动压缩为 dataURL 存在本机内存，提交时由 p04.js 写入 photoList。
   ============================================================ */
(function () {
  'use strict';
  var MAX = 9;          /* 最多 9 张 */
  var MAX_EDGE = 900;   /* 长边像素上限 */
  var QUALITY = 0.72;   /* JPEG 质量 */

  function compress(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var w = img.width, h = img.height;
        var scale = Math.min(1, MAX_EDGE / Math.max(w, h));
        var cw = Math.round(w * scale), ch = Math.round(h * scale);
        var canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        cb(canvas.toDataURL('image/jpeg', QUALITY));
      };
      img.onerror = function () { cb(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(file);
  }

  function mount(form) {
    if (!form || form.dataset.photoReady) return;
    var input = form.querySelector('[data-photo-input]');
    var preview = form.querySelector('[data-photo-preview]');
    var counter = form.querySelector('[name=photos]');
    if (!input || !preview) return;
    form.dataset.photoReady = '1';
    form._p04Photos = form._p04Photos || [];

    function sync() {
      var list = form._p04Photos;
      /* 与 p04.js 的 photosOf() 保持一致：数量写入隐藏域 */
      if (counter) counter.value = String(list.length);
      var kb = list.reduce(function (n, p) { return n + Math.round((p.data.length * 0.75) / 1024); }, 0);
      var hint = form.querySelector('[data-photo-hint]');
      if (hint) {
        hint.textContent = list.length
          ? '已选 ' + list.length + ' 张，压缩后约 ' + kb + ' KB，仅保存在本机浏览器。'
          : '最多 9 张，支持 JPG / PNG；选择后自动压缩，仅保存在本机浏览器。';
      }
      preview.innerHTML = list.map(function (p, i) {
        return '<figure class="p04-photo-item">' +
          '<img src="' + p.data + '" alt="现场照片 ' + (i + 1) + '">' +
          '<button type="button" class="p04-photo-del" data-idx="' + i + '" aria-label="移除第 ' + (i + 1) + ' 张照片">×</button>' +
          '</figure>';
      }).join('');
    }

    input.addEventListener('change', function () {
      var files = Array.prototype.slice.call(input.files || []);
      if (!files.length) return;
      var room = MAX - form._p04Photos.length;
      if (room <= 0) {
        if (window.YC && YC.toast) YC.toast('最多 9 张，请先移除部分照片', 'warning');
        input.value = '';
        return;
      }
      var queue = files.slice(0, room);
      if (files.length > room && window.YC && YC.toast) YC.toast('最多 9 张，已保留前 ' + room + ' 张', 'warning');
      var done = 0;
      queue.forEach(function (f) {
        if (!/^image\//.test(f.type)) { done++; return; }
        compress(f, function (data) {
          if (data) form._p04Photos.push({ name: f.name, data: data });
          done++;
          if (done === queue.length) { sync(); input.value = ''; }
        });
      });
    });

    preview.addEventListener('click', function (e) {
      var b = e.target.closest('.p04-photo-del');
      if (!b) return;
      form._p04Photos.splice(Number(b.dataset.idx), 1);
      sync();
    });

    form._p04Reset = function () { form._p04Photos = []; sync(); };
    sync();
  }

  window.P04Photos = {
    mountAll: function () {
      document.querySelectorAll('form[data-photo-form]').forEach(mount);
    },
    list: function (form) {
      return (form && form._p04Photos) ? form._p04Photos.slice() : [];
    },
    reset: function (form) {
      if (form && form._p04Reset) form._p04Reset();
    },
    /** 缩略图 HTML，供工单/申请卡片复用 */
    thumbs: function (list, label) {
      if (!list || !list.length) return '';
      return '<div class="p04-photos">' + list.map(function (p, i) {
        return '<a class="p04-photo-thumb" href="' + p.data + '" target="_blank" rel="noopener" title="' + (label || '现场照片') + ' ' + (i + 1) + '">' +
          '<img src="' + p.data + '" alt="' + (label || '现场照片') + ' ' + (i + 1) + '" loading="lazy"></a>';
      }).join('') + '</div>';
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { window.P04Photos.mountAll(); });
  } else {
    window.P04Photos.mountAll();
  }
})();