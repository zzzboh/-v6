/* ============================================================
   core.js — 全站公共框架
   · 注入顶部导航（P01-01）与页脚（P01-05），一处修改全站生效
   · 双主题切换（localStorage 持久化 + 跟随系统）
   · 公共组件：YC.tag / YC.modal / YC.countdown / YC.toast 等
   · URL 参数与统一跳转工具
   公共文件，仅吴迪可修改
   ============================================================ */

(function (global) {
  'use strict';

  var BASE = document.body.dataset.base || './';   // './' 首页 | '../' pages/ 子页
  var PAGE = document.body.dataset.page || 'P01';

  /* ---------- 星空背景配置（深色主题；数据驱动，改一个常量即可换形态） ----------
     · STARFIELD_ENABLED：总开关。true=注入星图（方案B）；false=不注入，退回纯 CSS 渐变（方案A）
     · STAR_MAP_MODE：形态开关。当前 'galaxy-band'（银河密集带）；
       'constellation' 为旧版星座连线图，保留可随时切回。想换形态把这里改成对应键名即可，渲染函数无需改动
     · 坐标为 0-100 百分比；确定性伪随机保证每次刷新星点位置一致（闪烁才稳定不跳）
  */
  var STARFIELD_ENABLED = false;   // 旧星图已由 Canvas 银河（renderGalaxy）替代；改回 true 可恢复旧星图作备份
  var STAR_MAP_MODE = 'galaxy-band';
  var STAR_MAPS = {
    /* 第三版：银河密集带 —— 星点沿一条斜向曲线密集分布，越靠带心越亮越密，无连线 */
    'galaxy-band': {
      viewBox: '0 0 100 100',
      preserveAspectRatio: 'xMidYMid slice',
      band: {
        from: [6, 88], to: [96, 14],  // 星带走向：左下 → 右上
        width: 11,                    // 带的半宽（百分比）
        wave: { amp: 5, freq: 0.09 }, // 叠加的正弦弯曲，让星带自然
        core: 190,                    // 带内星点数（密集）
        halo: 70                      // 带外稀疏散星数
      }
    },
    /* 旧版保留：星座 + 散星（含连线），需要时把 STAR_MAP_MODE 改成 'constellation' 即可 */
    constellation: {
      viewBox: '0 0 100 100',
      preserveAspectRatio: 'xMidYMid slice',
      constellations: [
        { stars: [[22,30],[28,26],[34,27],[39,32],[45,34],[50,40],[55,38]],
          links: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]], bright: [0,3,6] },
        { stars: [[70,22],[78,24],[69,34],[74,35],[79,36],[68,48],[80,50]],
          links: [[0,1],[0,2],[1,4],[2,3],[3,4],[2,5],[4,6],[5,6]], bright: [2,3,4] },
        { stars: [[30,62],[38,70],[46,61],[54,70],[62,60]],
          links: [[0,1],[1,2],[2,3],[3,4]], bright: [2] }
      ],
      scatter: [
        [12,18,.28,-.4],[18,44,.22,-1.7],[26,12,.30,-2.3],[40,16,.24,-.9],
        [48,48,.20,-3.1],[58,20,.26,-1.2],[84,30,.28,-2.6],[88,56,.22,-.6],
        [64,76,.30,-1.9],[36,84,.24,-2.8],[16,72,.26,-1.4],[74,68,.20,-3.4]
      ]
    }
  };

  // 确定性伪随机（线性同余），保证星点位置每次刷新一致
  function seededRandom(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* ---------- 主题 ---------- */
  var THEME_KEY = 'yc-theme';
  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function applyTheme(t) {
    document.documentElement.dataset.theme = (t === 'system' ? systemTheme() : t);
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    applyTheme(saved || 'system');
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
        var cur = null; try { cur = localStorage.getItem(THEME_KEY); } catch (e) {}
        if (!cur) applyTheme('system');
      });
    }
  }
  function toggleTheme() {
    var cur = document.documentElement.dataset.theme;
    var next = cur === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme(next);
    YC.toast('已切换到' + (next === 'dark' ? '银河自习室（深色）' : '国画清雅（浅色）') + '主题', 'success');
    return next;
  }

  /* ---------- 路径工具 ---------- */
  function inPages() { return BASE === '../'; }
  function pageHref(file) { return inPages() ? file : 'pages/' + file; }   // 页面间链接
  function homeHref() { return inPages() ? '../index.html' : 'index.html'; } // 回首页（根目录）
  function asset(path) { return BASE + path; }                            // 静态资源

  /* ---------- 导航数据 ---------- */
  var NAV = [
    ['P01', '首页',           'index.html'],
    ['P02', '空间查询与预约', 'p02.html'],
    ['P03', '座位使用',       'p03.html'],
    ['P04', '消息服务',       'p04.html'],
    ['P05', '个人中心',       'p05.html'],
    ['P06', '自习社区',       'p06.html']
  ];
  function isActive(p) { return PAGE === p || PAGE.indexOf(p + '-') === 0; }

  /* ---------- 面包屑元数据：data-page -> 显示名 / 父栏目 / 本页文件 ---------- */
  var PAGE_META = {
    'P02':   { name: '空间查询与预约', parent: 'P02', parentName: '空间查询与预约', file: 'p02.html' },
    'P03':   { name: '座位使用管理',   parent: 'P03', parentName: '座位使用',       file: 'p03.html' },
    'P04':   { name: '消息与服务',     parent: 'P04', parentName: '消息服务',       file: 'p04.html' },
    'P05':   { name: '个人中心',       parent: 'P05', parentName: '个人中心',       file: 'p05.html' },
    'P06':   { name: '自习社区',       parent: 'P06', parentName: '自习社区',       file: 'p06.html' },
    'P07':   { name: '志愿者工作台',   parent: 'P07', parentName: '志愿者工作台',   file: 'p07.html' },
    'P02-01': { name: '数字地图展示',   parent: 'P02', parentName: '空间查询与预约', file: 'p02-01.html' },
    'P02-02': { name: '空间与设施详情', parent: 'P02', parentName: '空间查询与预约', file: 'p02-02.html' },
    'P02-03': { name: '预约登记与确认', parent: 'P02', parentName: '空间查询与预约', file: 'p02-03.html' },
    'P04-01': { name: '消息中心',       parent: 'P04', parentName: '消息服务',       file: 'p04-01.html' },
    'P04-02': { name: '遗留物品服务',   parent: 'P04', parentName: '消息服务',       file: 'p04-02.html' },
    'P05-01': { name: '账号与系统',     parent: 'P05', parentName: '个人中心',       file: 'p05-01.html' },
    'P05-02': { name: '信用与记录',     parent: 'P05', parentName: '个人中心',       file: 'p05-02.html' },
    'P05-03': { name: '星标与偏好设置', parent: 'P05', parentName: '个人中心',       file: 'p05-03.html' },
    'P07-01': { name: '任务与请求',     parent: 'P07', parentName: '志愿者工作台',   file: 'p07-01.html' },
    'P07-02': { name: '个人管理中心',   parent: 'P07', parentName: '志愿者工作台',   file: 'p07-02.html' }
  };

  function getUser() {
    try { return JSON.parse(localStorage.getItem('yc-user') || 'null'); } catch (e) { return null; }
  }
  function unreadCount() {
    var read = []; try { read = JSON.parse(localStorage.getItem('yc-notices-read') || '[]'); } catch (e) {}
    var list = (global.YC_DATA && global.YC_DATA.notices) || [];
    return list.filter(function (n) { return read.indexOf(n.id) < 0; }).length;
  }

  function headerHTML() {
    var u = getUser();
    var unread = unreadCount();
    var roleExtra = (u && u.loggedIn)
      ? '<a href="' + pageHref('p07.html') + '">志愿者工作台</a>'
      : '';
    return '' +
      '<header class="yc-header"><div class="yc-header-inner">' +
        '<a class="yc-logo" href="' + homeHref() + '">' +
          '<img class="logo-light" src="' + asset('assets/logo-light.png') + '" alt="云窗自习">' +
          '<img class="logo-dark" src="' + asset('assets/logo-dark.png') + '" alt="云窗自习">' +
          '<span>云窗自习</span></a>' +
        '<nav class="yc-nav" aria-label="主导航">' +
          NAV.map(function (item) {
            return '<a href="' + (item[1] === '首页' ? homeHref() : pageHref(item[2])) +
              '" class="' + (isActive(item[0]) ? 'is-active' : '') + '">' + item[1] + '</a>';
          }).join('') + roleExtra +
        '</nav>' +
        '<div class="yc-header-actions">' +
          '<button id="yc-theme-toggle" class="yc-icon-btn" aria-label="切换主题" title="切换主题">◐</button>' +
          (u && u.loggedIn
            ? '<a href="' + pageHref('p05.html') + '">' + (u.name || '我的账号') + '</a>'
            : '<a href="' + pageHref('p05-01.html') + '">登录/注册</a>') +
          '<a href="' + pageHref('p04-01.html') + '">消息' + (unread ? '<span class="yc-badge">' + unread + '</span>' : '') + '</a>' +
        '</div>' +
      '</div></header>';
  }

  function footerHTML() {
    return '' +
      '<footer class="yc-footer" data-block="P01-05">' +
        '<span>关于我们</span>' +
        '<a href="' + pageHref('p04-01.html') + '?tab=guide">帮助中心</a>' +
        '<a href="' + pageHref('p04-01.html') + '?tab=feedback">意见反馈</a>' +
        '<a href="' + pageHref('p07.html') + '">志愿者工作台</a>' +
        '<span class="yc-copy">© 2026 云窗自习 · 课程设计作品</span>' +
      '</footer>';
  }

  function renderHeader() {
    var el = document.getElementById('site-header');
    if (el) {
      el.innerHTML = headerHTML();
      var btn = document.getElementById('yc-theme-toggle');
      if (btn) btn.addEventListener('click', toggleTheme);
    }
  }
  function renderFooter() {
    var el = document.getElementById('site-footer');
    if (el) el.innerHTML = footerHTML();
  }
  function renderBreadcrumb() {
    if (PAGE === 'P01') return;                                  // 首页不注入
    var main = document.querySelector('.yc-main');
    if (!main || main.querySelector('.yc-breadcrumb')) return;   // 幂等
    var meta = PAGE_META[PAGE];
    if (!meta) return;                                           // 未登记页安全降级
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    var sep = '<span class="yc-breadcrumb-sep" aria-hidden="true">›</span>';
    var parts = ['<a href="' + homeHref() + '">首页</a>'];
    if (meta.parent !== PAGE) {
      var p = PAGE_META[meta.parent];
      if (p) parts.push('<a href="' + pageHref(p.file) + '">' + esc(meta.parentName) + '</a>');
    }
    parts.push('<span class="yc-breadcrumb-current" aria-current="page">' + esc(meta.name) + '</span>');
    var nav = document.createElement('nav');
    nav.className = 'yc-breadcrumb';
    nav.setAttribute('aria-label', '面包屑导航');
    nav.innerHTML = parts.join(sep);
    main.insertBefore(nav, main.firstElementChild);
  }

  /* ---------- 星空渲染 ---------- */
  function starSVG(cfg) {
    var p = ['<svg class="yc-starfield-svg" viewBox="' + cfg.viewBox +
      '" preserveAspectRatio="' + cfg.preserveAspectRatio + '" aria-hidden="true" focusable="false">'];
    if (cfg.band) {
      // 银河密集带：沿曲线生成星点，带心附近更亮更大
      var b = cfg.band, rnd = seededRandom(20261212);
      var dx = b.to[0] - b.from[0], dy = b.to[1] - b.from[1];
      var len = Math.sqrt(dx * dx + dy * dy), nx = -dy / len, ny = dx / len;  // 法线方向
      function emit(count, spread, coreMode) {
        for (var i = 0; i < count; i++) {
          var t = rnd();
          var off = (rnd() + rnd() + rnd() - 1.5) * spread;  // 近似正态，聚集在带心
          var cx = b.from[0] + dx * t, cy = b.from[1] + dy * t;
          var wx = nx * Math.sin(t * Math.PI * 2 / b.wave.freq * 0.1) * b.wave.amp;
          var wy = ny * Math.sin(t * Math.PI * 2 / b.wave.freq * 0.1) * b.wave.amp;
          var x = cx + nx * off + wx, y = cy + ny * off + wy;
          if (x < -2 || x > 102 || y < -2 || y > 102) continue;
          var near = 1 - Math.min(1, Math.abs(off) / spread);  // 0..1，越近带心越大
          var r = coreMode ? (.07 + near * .22 + rnd() * .09) : (.06 + rnd() * .12);
          var bright = coreMode && near > .62 && rnd() > .45;
          p.push('<circle class="yc-star' + (bright ? ' yc-star--bright' : '') +
            '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(2) +
            '" style="--d:-' + (rnd() * 6).toFixed(2) + 's"/>');
        }
      }
      emit(b.core, b.width, true);   // 带内密集星
      emit(b.halo, b.width * 2.6, false);  // 带外稀疏散星
    } else {
      // 旧版星座连线图
      cfg.constellations.forEach(function (c) {
        c.links.forEach(function (l) {
          var a = c.stars[l[0]], bb = c.stars[l[1]];
          p.push('<line class="yc-star-line" x1="' + a[0] + '" y1="' + a[1] +
            '" x2="' + bb[0] + '" y2="' + bb[1] + '"/>');
        });
        c.stars.forEach(function (s, i) {
          var bright = (c.bright || []).indexOf(i) >= 0;
          p.push('<circle class="yc-star' + (bright ? ' yc-star--bright' : '') +
            '" cx="' + s[0] + '" cy="' + s[1] + '" r="' + (bright ? .7 : .45) +
            '" style="--d:-' + (i * .37).toFixed(2) + 's"/>');
        });
      });
      cfg.scatter.forEach(function (s) {
        p.push('<circle class="yc-star yc-star--scatter" cx="' + s[0] + '" cy="' + s[1] +
          '" r="' + s[2] + '" style="--d:' + s[3] + 's"/>');
      });
    }
    p.push('</svg>');
    return p.join('');
  }
  function renderStarfield() {
    if (!STARFIELD_ENABLED || !STAR_MAPS[STAR_MAP_MODE]) return;   // 方案A：不注入任何节点
    if (document.getElementById('yc-starfield')) return;           // 幂等，防止重复注入
    var w = document.createElement('div');
    w.id = 'yc-starfield';
    w.className = 'yc-starfield';
    w.setAttribute('aria-hidden', 'true');
    w.innerHTML = starSVG(STAR_MAPS[STAR_MAP_MODE]);
    document.body.insertBefore(w, document.body.firstChild);
  }

  /* ---------- 浅色水波背景（Canvas，水在下天在上；参考 wave-bg-code / bowen.html） ----------
     12 层正弦波叠加，只画视口下半屏（45%~100%），上缘用 destination-out 柔和擦除；
     线色跟随 --yc-primary-2；深色/后台/减少动画时真正停止 rAF。零外部依赖。
  */
  function renderWavefield() {
    if (document.getElementById('yc-wavefield')) return;   // 幂等
    var reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = !!(reduceMQ && reduceMQ.matches);

    var wrap = document.createElement('div');
    wrap.id = 'yc-wavefield';
    wrap.className = 'yc-wavefield';
    wrap.setAttribute('aria-hidden', 'true');
    var canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    document.body.insertBefore(wrap, document.body.firstChild);

    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, time = 0, rafId = 0;
    var lineRGB = { r: 40, g: 79, b: 92 };

    // bowen.html 下半屏参数：每层带 yOffset:0（wave-bg.js 漏此字段会 NaN）
    var WAVES = [
      { baseY: 0.55, amp: 38, freq: 0.006,  speed: 0.012, phase: 0.0, opacity: 0.32, yOffset: 0 },
      { baseY: 0.60, amp: 34, freq: 0.007,  speed: 0.010, phase: 0.4, opacity: 0.29, yOffset: 0 },
      { baseY: 0.65, amp: 32, freq: 0.0055, speed: 0.014, phase: 1.1, opacity: 0.26, yOffset: 0 },
      { baseY: 0.70, amp: 30, freq: 0.008,  speed: 0.011, phase: 0.7, opacity: 0.23, yOffset: 0 },
      { baseY: 0.75, amp: 26, freq: 0.0065, speed: 0.013, phase: 1.8, opacity: 0.20, yOffset: 0 },
      { baseY: 0.80, amp: 24, freq: 0.0075, speed: 0.009, phase: 2.3, opacity: 0.17, yOffset: 0 },
      { baseY: 0.84, amp: 22, freq: 0.005,  speed: 0.015, phase: 0.2, opacity: 0.14, yOffset: 0 },
      { baseY: 0.88, amp: 20, freq: 0.006,  speed: 0.012, phase: 1.5, opacity: 0.11, yOffset: 0 },
      { baseY: 0.92, amp: 18, freq: 0.007,  speed: 0.008, phase: 2.9, opacity: 0.09, yOffset: 0 },
      { baseY: 0.95, amp: 16, freq: 0.0055, speed: 0.010, phase: 0.9, opacity: 0.07, yOffset: 0 },
      { baseY: 0.97, amp: 14, freq: 0.0065, speed: 0.013, phase: 2.0, opacity: 0.06, yOffset: 0 },
      { baseY: 0.99, amp: 12, freq: 0.008,  speed: 0.011, phase: 1.3, opacity: 0.05, yOffset: 0 }
    ];

    function parseCSSColor(raw) {
      var s = (raw || '').trim();
      var hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
      if (hex) {
        var v = hex[1];
        if (v.length === 3) v = v.split('').map(function (c) { return c + c; }).join('');
        return { r: parseInt(v.substr(0, 2), 16), g: parseInt(v.substr(2, 2), 16), b: parseInt(v.substr(4, 2), 16) };
      }
      var rgb = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
      if (rgb) return { r: +rgb[1], g: +rgb[2], b: +rgb[3] };
      return { r: 40, g: 79, b: 92 };
    }
    function readLineColor() {
      try {
        var v = getComputedStyle(document.documentElement).getPropertyValue('--yc-primary-2');
        if (v) lineRGB = parseCSSColor(v);
      } catch (e) {}
    }
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function drawWave(w) {
      var baseY = w.baseY * H + w.yOffset;
      var amp = w.amp * Math.min(1, H / 760);
      var phase = w.phase + time * w.speed;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (var x = 0; x <= W; x += 2) {
        var y = baseY
          + Math.sin(x * w.freq + phase) * amp
          + Math.sin(x * w.freq * 1.7 + phase * 1.3) * (amp * 0.25)
          + Math.sin(x * w.freq * 0.5 + phase * 0.7) * (amp * 0.4);
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(' + lineRGB.r + ',' + lineRGB.g + ',' + lineRGB.b + ',' + w.opacity + ')';
      ctx.lineWidth = 1.0;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    function shouldRun() {
      return !reduced && document.documentElement.dataset.theme !== 'dark' && document.visibilityState !== 'hidden';
    }
    function frame() {
      if (!shouldRun()) { rafId = 0; return; }        // 深色/后台/减少动画：真正停帧
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, H * 0.45, W, H * 0.55);             // 只画下半屏（水）
      ctx.clip();
      for (var i = 0; i < WAVES.length; i++) drawWave(WAVES[i]);
      // destination-out 只擦 canvas 自身像素，做水天柔和分界，不碰 body::before 云晕
      ctx.globalCompositeOperation = 'destination-out';
      var fade = ctx.createLinearGradient(0, H * 0.45, 0, H * 0.60);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, H * 0.45, W, H * 0.15);
      ctx.restore();
      time += 0.7;   // 相位推进步长：越小水波越慢（0.7 ≈ 慢30%）
      rafId = requestAnimationFrame(frame);
    }
    function start() {
      if (rafId || !shouldRun()) return;
      readLineColor();
      time = 0;
      rafId = requestAnimationFrame(frame);
    }
    function stop() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    }

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { if (shouldRun()) start(); else stop(); });
    if (window.MutationObserver) {
      new MutationObserver(function () { if (shouldRun()) start(); else stop(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
    if (reduceMQ && reduceMQ.addEventListener) {
      reduceMQ.addEventListener('change', function (e) { reduced = e.matches; if (reduced) stop(); else start(); });
    }
    resize();
    start();
  }

  /* ==================== GalaxyBg BEGIN ====================
     深色主题动态银河背景（参考 C:/Users/Wudi1/Desktop/银河/galaxy-bg.js，已转 ES5 并内联）
     纯 Canvas 2D、零依赖、file:// 可用。只在深色/可见/非减少动画时运行。
     颜色集中在 GALAXY_PALETTE（Canvas 需 RGB 数值，是 var(--yc-*) 变量的字面量例外，改色只改这里）。
     ============================================================ */
  var GALAXY_PALETTE = {
    sky: ['#0E1A3C', '#080F24', '#030612'],       // 夜空径向渐变三段
    clusters: [                                    // 5 个高斯星团：中心比例 / 半径比例 / 颜色RGB / 密度
      { x: 0.68, y: 0.22, r: 0.28, color: [220, 235, 255], density: 1.00 },
      { x: 0.28, y: 0.52, r: 0.22, color: [200, 195, 255], density: 0.75 },
      { x: 0.75, y: 0.72, r: 0.16, color: [255, 225, 185], density: 0.55 },
      { x: 0.50, y: 0.12, r: 0.14, color: [195, 215, 255], density: 0.45 },
      { x: 0.12, y: 0.82, r: 0.10, color: [235, 220, 255], density: 0.35 }
    ],
    nebula: [                                      // 星云斑：中心比例 / 半径比例 / RGBA
      { x: 0.68, y: 0.22, r: 0.28, c: [110, 130, 210, 0.30] },
      { x: 0.28, y: 0.52, r: 0.22, c: [140, 110, 200, 0.25] },
      { x: 0.75, y: 0.72, r: 0.16, c: [180, 130, 170, 0.20] },
      { x: 0.50, y: 0.12, r: 0.14, c: [120, 160, 220, 0.22] }
    ],
    farTint:  { purple: [210, 200, 240], blue: [200, 215, 245] }  // 远景散星偏色
  };

  var GalaxyBg = {
    _canvas: null, _ctx: null,
    _dpr: 1, _W: 0, _H: 0,
    _time: 0, _lastFrame: 0, _rafId: null,
    _layers: null, _nebulaPattern: null, _clusters: [], _resizeTimer: null,
    _onResize: null, _loopFn: null, _static: false,

    init: function (options) {
      var cfg = { canvasId: 'galaxy-canvas', density: 1.0 };
      if (options) { for (var k in options) if (options.hasOwnProperty(k)) cfg[k] = options[k]; }
      this._canvas = document.getElementById(cfg.canvasId);
      if (!this._canvas) return;
      this._ctx = this._canvas.getContext('2d', { alpha: true });
      this._static = !!cfg.static;
      this._onResize = this._onResize || function () {
        var self = this;
        if (self._resizeTimer) clearTimeout(self._resizeTimer);
        self._resizeTimer = setTimeout(function () {
          if (!self._canvas) return;                 // 停帧后定时器误触发保护
          self._resize(); self._buildClusters(); self._buildStars(self._density || 0.9); self._buildNebulaPattern();
          if (self._static) self._renderOnce();
        }, 180);
      }.bind(this);
      this._loopFn = this._loopFn || function (now) {
        var dt = Math.min((now - this._lastFrame) / 1000, 0.1);
        this._lastFrame = now; this._time += dt; this._render();
        this._rafId = requestAnimationFrame(this._loopFn);
      }.bind(this);
      window.addEventListener('resize', this._onResize);
      this._density = cfg.density;
      this._resize();
      this._buildClusters();
      this._buildStars(cfg.density);
      this._buildNebulaPattern();
      this._lastFrame = (window.performance && performance.now) ? performance.now() : Date.now();
      if (this._static) { this._renderOnce(); }
      else { this._rafId = requestAnimationFrame(this._loopFn); }
    },

    destroy: function () {
      if (this._rafId) cancelAnimationFrame(this._rafId);
      if (this._onResize) window.removeEventListener('resize', this._onResize);
      if (this._resizeTimer) { clearTimeout(this._resizeTimer); this._resizeTimer = null; }  // 补丁：清定时器
      this._rafId = null; this._layers = null; this._nebulaPattern = null;
      this._canvas = null; this._ctx = null;
    },

    _resize: function () {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      this._dpr = dpr;
      this._W = window.innerWidth; this._H = window.innerHeight;
      this._canvas.width = this._W * dpr; this._canvas.height = this._H * dpr;
      this._canvas.style.width = this._W + 'px'; this._canvas.style.height = this._H + 'px';
    },

    _buildClusters: function () {
      var W = this._W, H = this._H, M = Math.max(W, H);
      this._clusters = [];
      for (var i = 0; i < GALAXY_PALETTE.clusters.length; i++) {
        var c = GALAXY_PALETTE.clusters[i];
        this._clusters.push({ cx: W * c.x, cy: H * c.y, radius: M * c.r, color: c.color, density: c.density });
      }
    },

    _gaussPoint: function (cx, cy, spread) {
      var u = 0, v = 0;
      while (u === 0) u = Math.random();
      while (v === 0) v = Math.random();
      var z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
      var sigma = spread * 0.38;
      return { x: cx + z * sigma, y: cy + z * sigma * 0.9 };
    },

    _buildStars: function (densityMul) {
      var W = this._W, H = this._H, clusters = this._clusters;
      var layers = { far: [], mid: [], near: [] };
      var i, j, k;
      // 远景散星
      var farCount = Math.round((W * H / 10000) * 1.2 * densityMul);
      for (i = 0; i < farCount; i++) {
        layers.far.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: (Math.random() - 0.5) * 0.08, vy: (Math.random() - 0.5) * 0.08,
          size: 0.3 + Math.random() * 0.5, baseAlpha: 0.18 + Math.random() * 0.28,
          flickerSpeed: 0.4 + Math.random() * 1.2, flickerPhase: Math.random() * 6.28,
          tint: Math.random() < 0.3 ? 'purple' : 'blue'
        });
      }
      // 中景星团（高斯聚集）
      var baseMidCount = Math.round(280 * densityMul);
      var midPerCluster = Math.ceil(baseMidCount / clusters.length);
      for (i = 0; i < clusters.length; i++) {
        var cl = clusters[i];
        var actualCount = Math.round(midPerCluster * cl.density);
        for (j = 0; j < actualCount; j++) {
          var pos = this._gaussPoint(cl.cx, cl.cy, cl.radius);
          if (pos.x < -20 || pos.x > W + 20 || pos.y < -20 || pos.y > H + 20) continue;
          var dist = Math.sqrt((pos.x - cl.cx) * (pos.x - cl.cx) + (pos.y - cl.cy) * (pos.y - cl.cy));
          var near = Math.max(0, 1 - dist / cl.radius);
          layers.mid.push({
            x: pos.x, y: pos.y,
            vx: (Math.random() - 0.5) * 0.12 + (cl.cx - W / 2) * 0.0001,
            vy: (Math.random() - 0.5) * 0.12 + (cl.cy - H / 2) * 0.0001,
            size: 0.5 + near * 1.4 + Math.random() * 0.4, baseAlpha: 0.40 + near * 0.50,
            flickerSpeed: 0.8 + Math.random() * 2.2, flickerPhase: Math.random() * 6.28,
            clusterIdx: i,
            tint: Math.random() < 0.15 ? 'white' : (Math.random() < 0.25 ? 'gold' : 'cluster')
          });
        }
      }
      // 近景大亮星
      var nearCount = Math.round(22 * densityMul);
      for (k = 0; k < nearCount; k++) {
        var cl2 = clusters[Math.floor(Math.random() * clusters.length)];
        var pos2 = this._gaussPoint(cl2.cx, cl2.cy, cl2.radius * 0.55);
        layers.near.push({
          x: pos2.x, y: pos2.y,
          vx: (Math.random() - 0.5) * 0.1, vy: (Math.random() - 0.5) * 0.1,
          size: 1.6 + Math.random() * 1.8, baseAlpha: 0.85 + Math.random() * 0.15,
          flickerSpeed: 0.5 + Math.random() * 1.5, flickerPhase: Math.random() * 6.28
        });
      }
      this._layers = layers;
    },

    _buildNebulaPattern: function () {
      var W = this._W, H = this._H, dpr = this._dpr, self = this;
      var off = document.createElement('canvas');
      off.width = W * dpr; off.height = H * dpr;
      var octx = off.getContext('2d');
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // 夜空径向渐变
      var bg = octx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.85);
      bg.addColorStop(0, GALAXY_PALETTE.sky[0]);
      bg.addColorStop(0.5, GALAXY_PALETTE.sky[1]);
      bg.addColorStop(1, GALAXY_PALETTE.sky[2]);
      octx.fillStyle = bg; octx.fillRect(0, 0, W, H);
      // 星云斑（lighter 叠加）
      octx.save(); octx.globalCompositeOperation = 'lighter';
      GALAXY_PALETTE.nebula.forEach(function (s) {
        var cx = W * s.x, cy = H * s.y, r = Math.max(W, H) * s.r, c = s.c;
        var g = octx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + c[3] + ')');
        g.addColorStop(0.4, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (c[3] * 0.4) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        octx.fillStyle = g; octx.beginPath(); octx.arc(cx, cy, r, 0, Math.PI * 2); octx.fill();
      });
      octx.restore();
      // 噪点颗粒（一次性）
      octx.save(); octx.globalCompositeOperation = 'lighter';
      var grainCount = Math.round(W * H / 3000);
      for (var i = 0; i < grainCount; i++) {
        var gx = Math.random() * W, gy = Math.random() * H, boost = 0;
        for (var c = 0; c < self._clusters.length; c++) {
          var cl = self._clusters[c];
          var d = Math.sqrt((gx - cl.cx) * (gx - cl.cx) + (gy - cl.cy) * (gy - cl.cy));
          if (d < cl.radius) boost += (1 - d / cl.radius) * 0.6;
        }
        if (Math.random() > 0.3 + boost) continue;
        var alpha = 0.04 + Math.random() * 0.12, pick = Math.random(), r, gn, b;
        if (pick < 0.6)       { r = 180 + Math.random() * 40; gn = 200 + Math.random() * 40; b = 255; }
        else if (pick < 0.85) { r = 210 + Math.random() * 30; gn = 195 + Math.random() * 30; b = 255; }
        else                  { r = 255; gn = 220 + Math.random() * 30; b = 170 + Math.random() * 40; }
        octx.fillStyle = 'rgba(' + Math.floor(r) + ',' + Math.floor(gn) + ',' + Math.floor(b) + ',' + alpha + ')';
        octx.fillRect(gx, gy, 1.2, 1.2);
      }
      octx.restore();
      this._nebulaPattern = off;
    },

    _renderOnce: function () { this._render(); },

    _render: function () {
      if (!this._ctx || !this._nebulaPattern || !this._layers) return;
      var ctx = this._ctx, dpr = this._dpr, W = this._W, H = this._H;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(this._nebulaPattern, 0, 0, W * dpr, H * dpr, 0, 0, W, H);
      var t = this._time, layers = this._layers, i;

      // 远景散星
      ctx.save();
      var far = layers.far;
      for (i = 0; i < far.length; i++) {
        var s = far[i];
        s.x += s.vx; s.y += s.vy;
        if (s.x < -5) s.x = W + 5; if (s.x > W + 5) s.x = -5;
        if (s.y < -5) s.y = H + 5; if (s.y > H + 5) s.y = -5;
        var fl = 0.55 + 0.45 * Math.sin(t * s.flickerSpeed + s.flickerPhase);
        var a = s.baseAlpha * fl, tint = GALAXY_PALETTE.farTint[s.tint === 'purple' ? 'purple' : 'blue'];
        ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, 6.28);
        ctx.fillStyle = 'rgba(' + tint[0] + ',' + tint[1] + ',' + tint[2] + ',' + a + ')'; ctx.fill();
      }
      ctx.restore();

      // 中景星团（lighter）
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var mid = layers.mid;
      for (i = 0; i < mid.length; i++) {
        var m = mid[i];
        m.x += m.vx; m.y += m.vy;
        if (m.x < -10) m.x = W + 10; if (m.x > W + 10) m.x = -10;
        if (m.y < -10) m.y = H + 10; if (m.y > H + 10) m.y = -10;
        var mfl = 0.45 + 0.55 * Math.sin(t * m.flickerSpeed + m.flickerPhase), ma = m.baseAlpha * mfl;
        var mr, mg, mb;
        if (m.tint === 'gold')      { mr = 255; mg = 220 + Math.floor(mfl * 30); mb = 160; }
        else if (m.tint === 'white'){ mr = mg = mb = 255; }
        else if (m.clusterIdx !== undefined) { var cc = this._clusters[m.clusterIdx].color; mr = cc[0]; mg = cc[1]; mb = cc[2]; }
        else { mr = 220; mg = 230; mb = 255; }
        ctx.beginPath(); ctx.arc(m.x, m.y, m.size, 0, 6.28);
        ctx.fillStyle = 'rgba(' + mr + ',' + mg + ',' + mb + ',' + ma + ')'; ctx.fill();
      }
      ctx.restore();

      // 近景大亮星（光晕）
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var near = layers.near;
      for (i = 0; i < near.length; i++) {
        var n = near[i];
        n.x += n.vx; n.y += n.vy;
        if (n.x < -20) n.x = W + 20; if (n.x > W + 20) n.x = -20;
        if (n.y < -20) n.y = H + 20; if (n.y > H + 20) n.y = -20;
        var nfl = 0.5 + 0.5 * Math.sin(t * n.flickerSpeed + n.flickerPhase), na = n.baseAlpha * nfl;
        var glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.size * 8);
        glow.addColorStop(0, 'rgba(240, 245, 255,' + (na * 0.25) + ')');
        glow.addColorStop(0.3, 'rgba(200, 215, 255,' + (na * 0.08) + ')');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(n.x, n.y, n.size * 8, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(n.x, n.y, n.size, 0, 6.28);
        ctx.fillStyle = 'rgba(255,255,255,' + na + ')'; ctx.fill();
      }
      ctx.restore();
    }
  };

  /* ---------- 深色银河生命周期 ---------- */
  var galaxyOn = false;
  function galaxyShouldRun() {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return document.documentElement.dataset.theme === 'dark' && document.visibilityState !== 'hidden';
  }
  function syncGalaxy() {
    var want = galaxyShouldRun();
    if (want && !galaxyOn) {
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // 参考实现默认 1.0；首页卡片遮挡较多，取 1.1 保证留白处能看到星带
      GalaxyBg.init({ canvasId: 'galaxy-canvas', density: 1.1, static: reduce });
      galaxyOn = true;
    } else if (!want && galaxyOn) {
      GalaxyBg.destroy();
      galaxyOn = false;
    }
  }
  function renderGalaxy() {
    if (document.getElementById('yc-galaxyfield')) return;   // 幂等
    var wrap = document.createElement('div');
    wrap.id = 'yc-galaxyfield';
    wrap.className = 'yc-galaxyfield';
    wrap.setAttribute('aria-hidden', 'true');
    var canvas = document.createElement('canvas');
    canvas.id = 'galaxy-canvas';
    wrap.appendChild(canvas);
    document.body.insertBefore(wrap, document.body.firstChild);
    syncGalaxy();
    document.addEventListener('visibilitychange', syncGalaxy);
    if (window.MutationObserver) {
      new MutationObserver(syncGalaxy).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener) {
      window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function () {
        if (galaxyOn) { GalaxyBg.destroy(); galaxyOn = false; }
        syncGalaxy();
      });
    }
  }
  /* ==================== GalaxyBg END ==================== */

  /* ---------- URL 参数 ---------- */
  function param(name, fallback) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(location.search);
    return m ? decodeURIComponent(m[1]) : (fallback || '');
  }

  /* ---------- 公共组件 ---------- */
  var STATUS = ['空闲', '已预约', '使用中', '临时保留', '暂停使用'];
  function tag(status) {
    var s = STATUS.indexOf(status) >= 0 ? status : '空闲';
    return '<span class="yc-tag yc-tag--' + s + '">' + s + '</span>';
  }
  function toast(msg, type) {
    var wrap = document.querySelector('.yc-toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'yc-toast-wrap';
      document.body.appendChild(wrap);
    }
    var el = document.createElement('div');
    el.className = 'yc-toast' + (type ? ' yc-toast--' + type : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () { el.remove(); }, 3200);
  }
  function modal(title, html, onOk) {
    var mask = document.createElement('div');
    mask.className = 'yc-modal-mask';
    mask.innerHTML = '<div class="yc-modal"><h3>' + title + '</h3><div class="yc-modal-body">' + html + '</div>' +
      '<div class="yc-modal-actions"><button class="yc-btn" data-act="cancel">取消</button>' +
      '<button class="yc-btn yc-btn--primary" data-act="ok">确定</button></div></div>';
    document.body.appendChild(mask);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || (e.target.dataset && e.target.dataset.act === 'cancel')) mask.remove();
      if (e.target.dataset && e.target.dataset.act === 'ok') {
        if (!onOk || onOk(mask) !== false) mask.remove();
      }
    });
    return mask;
  }
  function countdown(el, seconds, onDone) {
    if (!el) return function () {};
    var end = Date.now() + seconds * 1000;
    var timer = setInterval(function () {
      var left = Math.max(0, Math.floor((end - Date.now()) / 1000));
      var m = Math.floor(left / 60), s = left % 60;
      el.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      el.classList.toggle('yc-countdown--warn', left <= 600 && left > 120);
      el.classList.toggle('yc-countdown--danger', left <= 120);
      if (left <= 0) { clearInterval(timer); if (onDone) onDone(); }
    }, 1000);
    return function () { clearInterval(timer); };
  }
  function requireLogin(msg) {
    var u = getUser();
    if (u && u.loggedIn) return true;
    toast(msg || '请先登录后再操作', 'warning');
    setTimeout(function () { location.href = pageHref('p05-01.html') + '?from=' + encodeURIComponent(PAGE); }, 900);
    return false;
  }

  /* ---------- 暴露 ---------- */
  global.YC = {
    BASE: BASE, PAGE: PAGE,
    renderHeader: renderHeader, renderBreadcrumb: renderBreadcrumb, renderFooter: renderFooter,
    renderStarfield: renderStarfield,
    renderWavefield: renderWavefield, renderGalaxy: renderGalaxy,
    toggleTheme: toggleTheme, initTheme: initTheme, systemTheme: systemTheme,
    pageHref: pageHref, homeHref: homeHref, asset: asset, param: param,
    getUser: getUser, unreadCount: unreadCount, requireLogin: requireLogin,
    tag: tag, toast: toast, modal: modal, countdown: countdown,
    STATUS: STATUS
  };

  // DOM 就绪后注入导航页脚、星图、水波与银河
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initTheme(); renderHeader(); renderBreadcrumb(); renderFooter(); renderStarfield(); renderWavefield(); renderGalaxy();
    });
  } else {
    initTheme(); renderHeader(); renderBreadcrumb(); renderFooter(); renderStarfield(); renderWavefield(); renderGalaxy();
  }
})(window);
