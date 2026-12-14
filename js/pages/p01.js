/* ============================================================
   p01.js — 首页 P01 交互
   负责人：吴迪
   区块：P01-02 燕园楼宇地图 / P01-03 星标空间 / P01-04 滚动公告

   数据全部来自 YC API；座位状态变化写入 localStorage，
   通过 YC.on('yc:data') 即时重绘，不直接修改 data/*.json。
   首页只展示星标，不提供增删星标入口（留给 P05-03 个人中心）。
   ============================================================ */

(function () {
  'use strict';
  var YC = window.YC;
  if (!YC) return;

  /* ---------- 燕园楼宇：素材 slug → 项目 code ---------- */
  var BUILDINGS = [
    { slug: 'teaching-1', name: '第一教学楼',   code: 'KJ-J01', label: [580, 245],  cloud: [570, 165] },
    { slug: 'teaching-2', name: '第二教学楼',   code: 'KJ-J02', label: [780, 570],  cloud: [780, 480] },
    { slug: 'teaching-3', name: '第三教学楼',   code: 'KJ-J03', label: [1120, 555], cloud: [1100, 460] },
    { slug: 'teaching-4', name: '第四教学楼',   code: 'KJ-J04', label: [970, 455],  cloud: [950, 360] },
    { slug: 'science',    name: '理科教学楼',   code: 'KJ-J05', label: [1080, 275], cloud: [1010, 180] },
    { slug: 'history',    name: '文史楼',       code: 'KJ-J06', label: [830, 330],  cloud: [785, 240] },
    { slug: 'geology',    name: '地学楼',       code: 'KJ-J08', label: [630, 420],  cloud: [590, 320] },
    { slug: 'intl',       name: '国际关系学院', code: 'KJ-J09', label: [260, 215],  cloud: [250, 110] },
    { slug: 'gov',        name: '政府管理学院', code: 'KJ-J10', label: [1070, 120], cloud: [1060, 35] },
    { slug: 'new-sun',    name: '新太阳学生中心', code: 'KJ-J12', label: [430, 635], cloud: [410, 540] },
    { slug: 'library',    name: '图书馆',       code: 'KJ-J13', label: [290, 400],  cloud: [260, 310] }
  ];
  var LEVEL_TO_CLASS = { '舒缓': 'cloud-relaxed', '适中': 'cloud-medium', '繁忙': 'cloud-busy' };
  var LEVEL_TO_DOT = { '舒缓': 'free', '适中': 'medium', '繁忙': 'crowded' };
  var CLOUD_PATH = 'M25 48 C5 44 5 20 25 18 C30 2 60 2 65 18 ' +
    'C82 6 100 22 94 38 C112 44 102 66 82 64 ' +
    'H32 C16 64 14 55 25 48Z';
  var REDRAW_KEYS = ['yc-seat-overrides', 'yc-stars', 'yc-bookings', 'yc-checkin', 'yc-notices-read'];

  var mapOverlay = document.getElementById('map-overlay');
  var starList = document.getElementById('star-list');
  var searchForm = document.getElementById('map-search');
  var searchInput = document.getElementById('map-search-input');

  function pad2(n) { return String(n).padStart(2, '0'); }
  function findBuilding(slug) {
    return BUILDINGS.filter(function (b) { return b.slug === slug; })[0] || null;
  }
  function getStats(code) {
    var c = YC.countBySpace(code);
    return (c && c.total) ? c : null;
  }
  function spaceName(code) {
    var sp = YC.getSpace(code);
    return sp ? sp.name : code;
  }

  /* ---------- P01-02 燕园楼宇地图 ---------- */
  function renderMap() {
    if (!mapOverlay) return;
    mapOverlay.innerHTML = BUILDINGS.map(function (b) {
      var c = getStats(b.code);
      var cls = c ? (LEVEL_TO_CLASS[c.level] || 'cloud-relaxed') : 'cloud-nodata';
      var big = c ? pad2(c.free) : '—';
      var small = c ? c.level : '暂无座位数据';
      var lx = b.label[0], ly = b.label[1], cx = b.cloud[0], cy = b.cloud[1];
      // 紧凑热区：只覆盖本楼宇「名称文字 + 祥云（含数字）」，四边留少量余量，避免邻里重叠
      var labelW = b.name.length * 21;
      var lx0 = lx - 3, ly0 = ly - 24;
      var lx1 = lx + labelW + 3, ly1 = ly + 8;
      var cx0 = cx + 10, cy0 = cy + 4;
      var cx1 = cx + 152, cy1 = cy + 94;
      var hx = Math.min(lx0, cx0);
      var hy = Math.min(ly0, cy0);
      var hw = Math.max(lx1, cx1) - hx;
      var hh = Math.max(ly1, cy1) - hy;
      return '<text class="building-label" data-building="' + b.slug + '" x="' + lx + '" y="' + ly + '">' + b.name + '</text>' +
        '<g class="ruyi-cloud ' + cls + '" data-building="' + b.slug + '" transform="translate(' + cx + ' ' + cy + ')">' +
          '<g transform="scale(1.4)">' +
            '<path d="' + CLOUD_PATH + '"/>' +
            '<text class="big" x="55" y="37" text-anchor="middle">' + big + '</text>' +
            '<text class="sm" x="55" y="50" text-anchor="middle">' + small + '</text>' +
          '</g>' +
        '</g>' +
        '<rect class="building-hit" data-building="' + b.slug + '" x="' + hx + '" y="' + hy +
          '" width="' + hw + '" height="' + hh + '"><title>' + b.name + ' · ' + small + '</title></rect>';
    }).join('');
    if (searchInput && searchInput.value.trim()) applySearchDim();
  }

  function openBuildingModal(slug) {
    var b = findBuilding(slug);
    if (!b) return;
    var fullName = spaceName(b.code);
    var c = getStats(b.code);

    if (!c) {
      YC.modal(fullName,
        '<p class="p01-modal-empty">暂无座位数据。可前往空间查询页查看详情。</p>' +
        '<a class="yc-btn yc-btn--sm" href="pages/p02-01.html?space=' + b.code + '">查看详情 →</a>',
        function () { return true; });
      return;
    }

    var seats = YC.getSeats().filter(function (s) { return s.space_code === b.code; });
    var html = '<p class="p01-modal-empty">空闲 ' + c.free + ' / ' + c.total + ' · 拥挤度 ' + c.level + '</p>' +
      seats.map(function (s) {
        var opts = (YC.STATUS || []).map(function (st) {
          return '<option value="' + st + '"' + (st === s.status ? ' selected' : '') + '>' + st + '</option>';
        }).join('');
        return '<div class="p01-seat-row" data-seat="' + s.seat_id + '">' +
          '<span>' + s.seat_id + ' · ' + (s.parent_name || s.space_name || '') + '</span>' +
          '<select class="p01-seat-status" aria-label="修改座位状态">' + opts + '</select>' +
          '</div>';
      }).join('');

    var mask = YC.modal(fullName, html, function () { return true; });
    mask.addEventListener('change', function (e) {
      if (!e.target.classList || !e.target.classList.contains('p01-seat-status')) return;
      var row = e.target.closest('.p01-seat-row');
      if (!row) return;
      YC.setSeatStatus(row.dataset.seat, e.target.value);
      YC.toast('座位状态已更新', 'success');
    });
  }

  function bindMap() {
    if (!mapOverlay) return;
    mapOverlay.addEventListener('click', function (e) {
      var hit = e.target.closest('.building-hit');
      if (hit) openBuildingModal(hit.dataset.building);
    });
  }

  /* ---------- 地图搜索：本地过滤 + 唯一命中跳 P02 ---------- */
  function searchMatches(q) {
    var kw = (q || '').trim().toLowerCase();
    if (!kw) return BUILDINGS.slice();
    return BUILDINGS.filter(function (b) {
      return (b.name + ' ' + b.code + ' ' + spaceName(b.code)).toLowerCase().indexOf(kw) >= 0;
    });
  }
  function applySearchDim() {
    if (!mapOverlay || !searchInput) return [];
    var q = searchInput.value.trim();
    if (!q) {
      Array.prototype.forEach.call(mapOverlay.querySelectorAll('[data-building]'), function (el) {
        el.classList.remove('is-dim');
      });
      return [];
    }
    var hits = searchMatches(q);
    var slugs = hits.map(function (b) { return b.slug; });
    Array.prototype.forEach.call(mapOverlay.querySelectorAll('[data-building]'), function (el) {
      el.classList.toggle('is-dim', slugs.indexOf(el.dataset.building) < 0);
    });
    return hits;
  }
  function bindSearch() {
    if (!searchForm || !searchInput) return;
    searchInput.addEventListener('input', applySearchDim);
    searchForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var hits = applySearchDim();
      if (hits.length === 1) {
        location.href = 'pages/p02-01.html?space=' + hits[0].code;
      } else if (hits.length > 1) {
        YC.toast('找到 ' + hits.length + ' 个结果，请继续输入楼宇名', 'warning');
      } else {
        YC.toast('未找到相关楼宇', 'warning');
      }
    });
  }

  /* ---------- 首页私有：点 logo 回放推窗动画（仅存在 intro-gate 的站点启用） ---------- */
  function bindLogoReplay() {
    if (!document.querySelector('script[src*="intro-gate.js"]')) return;  // A 仓库自动降级
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      if (typeof e.button === 'number' && e.button !== 0) return;
      var t = e.target;
      if (!t || !t.closest) return;
      var logo = t.closest('.yc-logo');
      if (!logo) return;                              // NAV「首页」不带 .yc-logo，不拦截
      var header = document.getElementById('site-header');
      if (!header || !header.contains(logo)) return;   // 只处理注入到 header 的 logo
      e.preventDefault();
      e.stopPropagation();
      window.location.href = 'intro.html?action=replay';
    }, true);   // 捕获阶段：p01.js 早于 core.js 的 DOMContentLoaded 注入 header
  }

  /* ---------- P01-04 滚动公告（纵向） ---------- */
  function renderNotice() {
    var track = document.getElementById('notice-track');
    var dots = document.getElementById('notice-dots');
    if (!track || !dots) return;

    var notices = YC.getNotices ? YC.getNotices() : ((window.YC_DATA && window.YC_DATA.notices) || []);
    var featured = ['CW-GG-002', 'CW-GG-005', 'CW-GG-001', 'CW-GG-004'];
    var slides = featured.map(function (id) {
      return notices.filter(function (n) { return n.id === id; })[0];
    }).filter(Boolean);
    if (!slides.length) slides = notices.slice(0, 4);
    if (!slides.length) return;

    track.innerHTML = slides.map(function (n) {
      return '<a class="yc-carousel-slide p01-notice-slide" href="pages/p04-01.html?id=' + n.id + '" data-id="' + n.id + '">' +
        '<span class="p01-notice-label">平台公告 · ' + n.category + '</span>' +
        '<span class="p01-notice-title">' + n.title + '</span>' +
        '<span class="p01-notice-summary">' + n.summary + '　[查看详情 →]</span>' +
        '</a>';
    }).join('');
    dots.innerHTML = slides.map(function (_, i) {
      return '<button class="yc-carousel-dot' + (i === 0 ? ' is-active' : '') + '" data-i="' + i +
        '" aria-label="第' + (i + 1) + '条公告"></button>';
    }).join('');

    var idx = 0, timer = null;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function go(i) {
      idx = (i + slides.length) % slides.length;
      track.style.transform = 'translateY(-' + (idx * 100) + '%)';
      Array.prototype.forEach.call(dots.children, function (d, j) {
        d.classList.toggle('is-active', j === idx);
      });
    }
    function play() {
      stop();
      if (reduce) return;
      timer = setInterval(function () { go(idx + 1); }, 5000);
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }

    document.getElementById('notice-prev').addEventListener('click', function () { go(idx - 1); play(); });
    document.getElementById('notice-next').addEventListener('click', function () { go(idx + 1); play(); });
    Array.prototype.forEach.call(dots.children, function (d) {
      d.addEventListener('click', function () { go(+d.dataset.i); play(); });
    });
    track.addEventListener('mouseenter', stop);
    track.addEventListener('mouseleave', play);
    track.addEventListener('click', function (e) {
      var a = e.target.closest('a[data-id]');
      if (a) YC.markNoticeRead(a.dataset.id);
    });
    play();
  }

  /* ---------- P01-03 星标空间 ---------- */
  function renderStars() {
    if (!starList) return;
    var stars = YC.getStars();
    var head = '<div class="p01-star-title">星标空间</div>' +
      '<div class="p01-star-sub">星标的自习地点 · 此刻空闲</div>';

    if (!stars.length) {
      starList.innerHTML = head + '<div class="p01-star-empty">还没有星标空间，<a href="pages/p05-03.html">去设置 →</a></div>';
      return;
    }

    starList.innerHTML = head + '<div class="p01-star-list">' + stars.map(function (id, i) {
      var s = YC.getSeat(id);
      if (!s) return '';
      var c = getStats(s.space_code);
      var dot = c ? (LEVEL_TO_DOT[c.level] || 'free') : 'nodata';
      var count = c ? pad2(c.free) : '—';
      var detail = spaceName(s.space_code) + ' · ' + s.seat_id;
      return '<div class="star-item" data-seat="' + s.seat_id + '" role="button" tabindex="0">' +
        '<span class="si-num">' + pad2(i + 1) + '</span>' +
        '<div><div class="si-name">' + (s.parent_name || s.space_name || s.seat_id) + '</div>' +
          '<div class="si-detail">' + detail + '</div></div>' +
        '<div class="si-count">' + count + '<small>空闲</small></div>' +
        '<span class="dot ' + dot + '"></span>' +
        '</div>';
    }).join('') + '</div>';
  }

  function bindStars() {
    if (!starList) return;
    starList.addEventListener('click', function (e) {
      var item = e.target.closest('.star-item');
      if (item) location.href = 'pages/p02-03.html?seat=' + encodeURIComponent(item.dataset.seat);
    });
  }

  /* ---------- 事件重绘 ---------- */
  function redraw() {
    renderMap();
    renderStars();
  }
  if (YC.on) {
    YC.on('yc:data', function (e) {
      if (e && e.key && REDRAW_KEYS.indexOf(e.key) >= 0) redraw();
    });
  }

  /* ---------- 初始化 ---------- */
  renderNotice();
  renderMap();
  renderStars();
  bindMap();
  bindStars();
  bindSearch();
  bindLogoReplay();
})();
