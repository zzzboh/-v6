/* ============================================================
   p02.js — 空间查询与预约 P02 / P02-01 / P02-02 / P02-03 共用私有脚本
   负责人：刘珣。二级页按 CONVENTIONS §1 共用本文件。
   闭环：地图定位 → 列表筛选 → 登记预约 → 保留倒计时 → 去签到（P03）
   存储仅复用 README §8 键：yc-bookings / yc-stars / yc-credits / yc-seat-overrides
   ============================================================ */

(function () {
  'use strict';
  var YC = window.YC;
  if (!YC) return;
  var PAGE = YC.PAGE;

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function el(id) { return document.getElementById(id); }
  function setText(id, v) { var n = el(id); if (n) n.textContent = v; }
  function timeStr(min) { return pad2(Math.floor(min / 60)) + ':' + pad2(min % 60); }
  function clockStr(ms) { var d = new Date(ms); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function uniq(arr) {
    var out = [];
    arr.forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    return out;
  }

  /* ---------- 数据派生 ---------- */
  function seats() { return YC.getSeats(); }
  function spacesWithSeats() {
    return uniq(seats().map(function (s) { return s.space_code; }));
  }
  var CN = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
  function floorOf(room, spaceName) {
    var m = /（(\d+)层/.exec(room);
    if (m) return m[1] + '层';
    m = /^([一二三四五六七八九十])层/.exec(room);
    if (m) return CN[m[1]] + '层';
    if (/一至五层/.test(room)) return '1–5层';
    if (/连廊/.test(room)) return '连廊';
    m = /([一二三四五六七八九十]|\d+)层/.exec(spaceName || '');
    if (m) return (CN[m[1]] || m[1]) + '层';
    return '全区';
  }
  function floorOrder(f) {
    if (f === '1–5层') return 90;
    if (f === '连廊') return 91;
    if (f === '全区') return 92;
    return parseInt(f, 10) || 0;
  }
  function roomsOf(code, floor) {
    var space = YC.getSpace(code);
    var groups = [];
    seats().forEach(function (s) {
      if (s.space_code !== code) return;
      var f = floorOf(s.parent_name, space ? space.name : '');
      if (floor && floor !== '全部' && f !== floor) return;
      var g = null;
      for (var i = 0; i < groups.length; i++) if (groups[i].name === s.parent_name) g = groups[i];
      if (!g) { g = { name: s.parent_name, floor: f, seats: [] }; groups.push(g); }
      g.seats.push(s);
    });
    return groups;
  }
  function floorsOf(code) {
    var space = YC.getSpace(code);
    var fs = uniq(seats().filter(function (s) { return s.space_code === code; })
      .map(function (s) { return floorOf(s.parent_name, space ? space.name : ''); }));
    return fs.sort(function (a, b) { return floorOrder(a) - floorOrder(b); });
  }
  function hoursOf(code) {
    var sp = YC.getSpace(code);
    var ms = sp ? (sp.hours || '').match(/\d{1,2}:\d{2}/g) : null;
    function toMin(t) { var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
    if (ms && ms.length >= 2) return { open: toMin(ms[0]), close: toMin(ms[ms.length - 1]) };
    if (ms && ms.length === 1) return { open: toMin(ms[0]), close: 1350 };
    return { open: 420, close: 1350 };
  }
  function steps() {
    var out = [];
    for (var m = 420; m <= 1350; m += 30) out.push(m);
    return out;
  }
  /* 设施分面：facilities 为 '/' 连接字符串 */
  function facetsOf(s) {
    var f = s.facilities || '';
    var pos = s.position || '';
    return {
      power: /电源|插座/.test(f) && !/无插座/.test(f),
      light: /教室顶灯|窗边/.test(f),
      quiet: s.type === '单人桌' || pos === '靠窗' || pos === '靠墙',
      discuss: /共享桌|大厅|长桌/.test(f + '/' + (s.type || '')),
      vent: /窗边/.test(f) || pos === '靠窗'
    };
  }
  var FACETS = [['power', '有插座'], ['light', '照明良好'], ['quiet', '安静区'], ['discuss', '讨论区'], ['vent', '可通风']];
  function facetLabels(s) {
    var fc = facetsOf(s), out = [];
    FACETS.forEach(function (f) { if (fc[f[0]]) out.push(f[1]); });
    return out;
  }
  function freeCount(list) {
    return list.filter(function (s) { return s.status === '空闲'; }).length;
  }
  function crowdOf(total, free) {
    var rate = total ? Math.round((total - free) / total * 100) : 0;
    return { rate: rate, level: rate < 40 ? '舒缓' : (rate < 70 ? '适中' : '繁忙') };
  }

  /* ---------- 预约保留与超时释放 ---------- */
  function deadlineOf(rec) { return new Date(rec.createdAt).getTime() + 30 * 60 * 1000; }
  function markExpired(rec) {
    var list = YC.read(YC.STORE_KEYS.BOOKINGS, []);
    var changed = false;
    list.forEach(function (b) {
      if (b.id === rec.id && b.status === 'active') { b.status = 'expired'; b.expiredAt = new Date().toISOString(); changed = true; }
    });
    if (!changed) return false;
    YC.write(YC.STORE_KEYS.BOOKINGS, list);
    YC.setSeatStatus(rec.seat_id, '空闲');
    YC.addCredit(-1, '预约超时未签到');
    return true;
  }
  function sweepExpired() {
    var now = Date.now(), n = 0;
    YC.read(YC.STORE_KEYS.BOOKINGS, []).forEach(function (b) {
      if (b.status === 'active' && deadlineOf(b) <= now) { if (markExpired(b)) n++; }
    });
    if (n) YC.toast(n + ' 条预约超时未签到：座位已恢复空闲，信用积分 -1', 'warning');
    return n;
  }
  var stopFns = [];
  function stopCountdowns() {
    stopFns.forEach(function (f) { f(); });
    stopFns = [];
  }
  function runCountdown(node, rec, onExpire) {
    if (!node) return;
    var secs = Math.max(0, Math.round((deadlineOf(rec) - Date.now()) / 1000));
    stopFns.push(YC.countdown(node, secs, onExpire));
  }
  function bookerName() {
    var u = YC.getUser();
    return (u && u.loggedIn && u.name) ? u.name : '演示身份 · 云窗同学';
  }

  /* ============================================================
     P02 模块首页
     ============================================================ */
  function renderHome() {
    var all = seats(), free = freeCount(all);
    setText('p02-stat-free', free);
    setText('p02-stat-buildings', spacesWithSeats().length);
    setText('p02-stat-stars', YC.getStars().length);
    var bk = YC.currentBooking();
    setText('p02-stat-book', bk ? bk.seat_id : '暂无');
    setText('p02-entry-map-meta', '已接入 ' + spacesWithSeats().length + ' 栋楼宇 · 当前空闲 ' + free + ' 席');
    var starFree = freeCount(all.filter(function (s) { return YC.getStars().indexOf(s.seat_id) >= 0; }));
    var metaList = el('p02-entry-list-meta');
    if (metaList) metaList.innerHTML = '我的星标 <strong class="is-star">' + YC.getStars().length + '</strong> 个 · 其中空闲 ' + starFree + ' 席';
    var metaBook = el('p02-entry-book-meta');
    if (metaBook) metaBook.innerHTML = bk
      ? '进行中预约 <strong class="is-book">' + esc(bk.seat_id) + '</strong> · ' + esc(bk.start) + '–' + esc(bk.end)
      : '暂无进行中预约 · 提交后保留 30 分钟';
    /* 地图缩略图：取一教 101 两排真实状态 */
    var thumb = el('p02-thumb-map');
    if (thumb) {
      var sample = all.filter(function (s) { return s.space_code === 'KJ-J01'; }).slice(0, 16);
      thumb.innerHTML = sample.map(function (s) { return '<i data-s="' + esc(s.status) + '"></i>'; }).join('');
    }
    var tl = el('p02-thumb-list');
    if (tl) {
      tl.innerHTML = all.slice(0, 3).map(function (s) {
        return '<span><i data-s="' + esc(s.status) + '"></i>' + esc(s.seat_id) + '<em>' + esc(s.status) + '</em></span>';
      }).join('');
    }
    renderReminder();
  }
  function renderReminder() {
    var sec = el('p02-reminder');
    if (!sec) return;
    stopCountdowns();
    var bk = YC.currentBooking();
    if (!bk) { sec.hidden = true; sec.innerHTML = ''; return; }
    var seat = YC.getSeat(bk.seat_id);
    sec.hidden = false;
    sec.innerHTML =
      '<span class="p02-reminder-label">您有一个有效预约</span>' +
      '<span class="p02-reminder-seat">' + esc(bk.seat_id) + '</span>' +
      '<span class="yc-small yc-muted">' + esc(seat ? seat.space_name + ' · ' + seat.parent_name : '') + ' · ' + esc(bk.start) + '–' + esc(bk.end) + '</span>' +
      '<span class="p02-reminder-count"><span class="yc-hint">保留截止 ' + clockStr(deadlineOf(bk)) + ' · 剩余</span>' +
      '<span class="yc-countdown" id="p02-reminder-cd">30:00</span></span>' +
      '<a class="yc-btn yc-btn--primary yc-btn--sm" href="' + YC.pageHref('p03.html') + '?seat=' + encodeURIComponent(bk.seat_id) + '">去签到</a>' +
      '<a class="yc-btn yc-btn--sm" href="' + YC.pageHref('p02-03.html') + '">预约详情</a>';
    runCountdown(el('p02-reminder-cd'), bk, function () {
      if (markExpired(bk)) YC.toast('预约 ' + bk.id + ' 超时未签到，座位已恢复空闲', 'warning');
      renderReminder();
    });
  }

  /* ============================================================
     P02-01 数字地图展示
     ============================================================ */
  var mBld = '', mFloor = '';
  function initMap() {
    var withSeats = spacesWithSeats();
    var pSpace = YC.param('space');
    mBld = YC.getSpace(pSpace) ? pSpace : (withSeats[0] || 'KJ-J01');
    var fs = floorsOf(mBld);
    var pFloor = YC.param('floor');
    mFloor = fs.indexOf(pFloor) >= 0 ? pFloor : (fs[0] || '全部');
    renderMapSide(); renderMap(); renderLegend(); renderOver(); bindMap();
  }
  function renderMapSide() {
    var sel = el('p02-building');
    if (sel) {
      var withSeats = spacesWithSeats();
      sel.innerHTML = YC.getSpaces().map(function (sp) {
        return '<option value="' + esc(sp.code) + '"' + (sp.code === mBld ? ' selected' : '') + '>' +
          esc(sp.name) + (withSeats.indexOf(sp.code) < 0 ? '（明细未接入）' : '') + '</option>';
      }).join('');
    }
    var chips = el('p02-floors');
    if (chips) {
      var fs = floorsOf(mBld);
      chips.innerHTML = fs.length
        ? fs.map(function (f) {
          return '<button class="p02-floor-chip' + (f === mFloor ? ' is-active' : '') + '" data-floor="' + esc(f) + '">' + esc(f) + '</button>';
        }).join('')
        : '<span class="yc-small yc-faint">该楼宇暂无楼层明细</span>';
    }
    var sp = YC.getSpace(mBld);
    var info = el('p02-side-info');
    if (info && sp) {
      info.innerHTML =
        '<div><dt>开放时段</dt><dd>' + esc(sp.hours) + '</dd></div>' +
        '<div><dt>位置</dt><dd>' + esc(sp.location) + '</dd></div>' +
        '<div><dt>容量</dt><dd>' + esc(sp.capacity) + '</dd></div>';
    }
    var link = el('p02-side-list-link');
    if (link) link.href = YC.pageHref('p02-02.html') + '?space=' + encodeURIComponent(mBld);
  }
  function renderMap() {
    var box = el('p02-map-body');
    if (!box) return;
    var sp = YC.getSpace(mBld);
    setText('p02-map-title', sp ? sp.name : mBld);
    setText('p02-map-sub', mFloor + ' · ' + roomsOf(mBld, mFloor).length + ' 个区域');
    var planBtn = el('p02-plan-btn');
    var planFig = el('p02-plan');
    var planImg = el('p02-plan-img');
    var hasPlan = mBld === 'KJ-J01' || mBld === 'KJ-J12';
    if (planBtn) planBtn.hidden = !hasPlan;
    if (planFig) {
      planFig.hidden = true;
      if (hasPlan && planImg) {
        planImg.src = YC.asset(mBld === 'KJ-J01' ? 'assets/floor-j1.png' : 'assets/floor-sun.png');
        planImg.alt = (mBld === 'KJ-J01' ? '一教' : '新太阳') + '座位平面示意图';
        setText('p02-plan-cap', (mBld === 'KJ-J01' ? '一教座位平面示意图（CW-KJ-014）' : '新太阳学习区平面示意图（CW-KJ-015）') + ' · 色块图按演示座位明细绘制');
      }
    }
    var rooms = roomsOf(mBld, mFloor);
    if (!rooms.length) {
      box.innerHTML =
        '<div class="p02-map-empty yc-card">' +
        '<h3>座位明细暂未接入演示数据</h3>' +
        '<p>' + esc(sp ? sp.name : mBld) + ' 的开放信息已收录，但作业2座位明细仅覆盖一教、二教、三教与新太阳四处。<br>可先切换至已接入楼宇查看色块图。</p>' +
        '<div class="p02-quick-buildings">' + spacesWithSeats().map(function (c) {
          var s2 = YC.getSpace(c);
          return '<button class="yc-btn yc-btn--sm" data-goto="' + esc(c) + '">' + esc(s2 ? s2.name : c) + '</button>';
        }).join('') + '</div></div>';
      return;
    }
    var stars = YC.getStars();
    box.innerHTML = rooms.map(function (g) {
      var rows = uniq(g.seats.map(function (s) { return s.row; }));
      var free = freeCount(g.seats);
      return '<div class="p02-room">' +
        '<div class="p02-room-head"><h3>' + esc(g.name) + '</h3>' +
        '<span class="p02-room-free">空闲 ' + free + '</span><span>/ ' + g.seats.length + ' 席</span></div>' +
        rows.map(function (r) {
          return '<div class="p02-row"><span class="p02-row-label">' + esc(r) + '</span><span class="p02-cells">' +
            g.seats.filter(function (s) { return s.row === r; }).map(function (s, i) {
              var suffix = s.seat_id.split('-').pop();
              return '<button class="p02-cell' + (stars.indexOf(s.seat_id) >= 0 ? ' is-star' : '') + '" data-s="' + esc(s.status) + '" data-seat="' + esc(s.seat_id) + '" style="--d:-' + ((i * 0.37) % 2.8).toFixed(2) + 's" ' +
                'title="' + esc(s.seat_id + ' · ' + s.status + ' · ' + (s.position || s.type)) + '" aria-label="' + esc(s.seat_id + ' ' + s.status) + '">' + esc(suffix) + '</button>';
            }).join('') + '</span></div>';
        }).join('') + '</div>';
    }).join('');
  }
  function renderLegend() {
    var box = el('p02-legend');
    if (!box) return;
    var desc = {
      '空闲': '可直接预约，深色主题下星点闪烁',
      '已预约': '保留 30 分钟，等待签到',
      '使用中': '已签到，正在使用',
      '临时保留': '临时离座保留中，超时释放',
      '暂停使用': '检修或停用，不可预约'
    };
    box.innerHTML = YC.STATUS.map(function (s) {
      return '<div class="p02-legend-item" data-s="' + esc(s) + '"><span class="p02-legend-swatch"></span>' +
        YC.tag(s) + '<p>' + desc[s] + '</p></div>';
    }).join('');
  }
  function renderOver() {
    var rooms = roomsOf(mBld, mFloor);
    var all = [];
    rooms.forEach(function (g) { all = all.concat(g.seats); });
    var free = freeCount(all);
    var c = crowdOf(all.length, free);
    setText('p02-over-free', free);
    setText('p02-over-total', '/ ' + all.length + ' 席');
    setText('p02-over-place', (YC.getSpace(mBld) || {}).name + ' · ' + mFloor);
    setText('p02-crowd-rate', c.rate + '%');
    setText('p02-crowd-level', '拥挤度 ' + c.level);
    var fill = el('p02-crowd-fill');
    if (fill) { fill.style.width = c.rate + '%'; fill.setAttribute('data-level', c.level); }
    var rc = el('p02-over-rooms');
    if (rc) {
      rc.innerHTML = rooms.length ? rooms.map(function (g) {
        return '<span class="p02-chip">' + esc(g.name) + ' 空闲 ' + freeCount(g.seats) + '/' + g.seats.length + '</span>';
      }).join('') : '<span class="p02-chip">座位明细暂未接入演示数据</span>';
    }
    var link = el('p02-over-link');
    if (link) link.href = YC.pageHref('p02-02.html') + '?space=' + encodeURIComponent(mBld) + '&floor=' + encodeURIComponent(mFloor);
    var note = el('p02-over-note');
    if (note) note.textContent = all.length
      ? '拥挤度 = 非空闲座位占比；舒缓 < 40% ≤ 适中 < 70% ≤ 繁忙。'
      : '该楼宇暂无座位明细，概览以 0 席计，切换已接入楼宇可查看实时拥挤度。';
  }
  function bindMap() {
    var sel = el('p02-building');
    if (sel) sel.addEventListener('change', function () {
      mBld = sel.value;
      var fs = floorsOf(mBld);
      mFloor = fs[0] || '全部';
      renderMapSide(); renderMap(); renderOver();
    });
    var chips = el('p02-floors');
    if (chips) chips.addEventListener('click', function (e) {
      var b = e.target.closest('[data-floor]');
      if (!b) return;
      mFloor = b.dataset.floor;
      renderMapSide(); renderMap(); renderOver();
    });
    var body = el('p02-map-body');
    if (body) body.addEventListener('click', function (e) {
      var goto = e.target.closest('[data-goto]');
      if (goto) {
        mBld = goto.dataset.goto;
        mFloor = floorsOf(mBld)[0] || '全部';
        renderMapSide(); renderMap(); renderOver();
        return;
      }
      var cell = e.target.closest('[data-seat]');
      if (cell) location.href = YC.pageHref('p02-02.html') + '?seat=' + encodeURIComponent(cell.dataset.seat);
    });
    var planBtn = el('p02-plan-btn');
    if (planBtn) planBtn.addEventListener('click', function () {
      var fig = el('p02-plan');
      if (!fig) return;
      fig.hidden = !fig.hidden;
      planBtn.textContent = fig.hidden ? '查看平面示意图' : '收起平面示意图';
    });
  }

  /* ============================================================
     P02-02 空间与设施详情
     ============================================================ */
  var fBld = '', fFloor = '全部', fRoom = '全部', fStatus = '全部';
  var fFacets = {};
  var fSel = '';
  function baseFiltered() {
    return seats().filter(function (s) {
      if (fBld && s.space_code !== fBld) return false;
      var sp = YC.getSpace(s.space_code);
      if (fFloor !== '全部' && floorOf(s.parent_name, sp ? sp.name : '') !== fFloor) return false;
      if (fRoom !== '全部' && s.parent_name !== fRoom) return false;
      return true;
    });
  }
  function filtered() {
    return baseFiltered().filter(function (s) {
      if (fStatus !== '全部' && s.status !== fStatus) return false;
      var fc = facetsOf(s);
      for (var i = 0; i < FACETS.length; i++) if (fFacets[FACETS[i][0]] && !fc[FACETS[i][0]]) return false;
      return true;
    });
  }
  function initList() {
    var pSeat = YC.param('seat');
    var seat = pSeat ? YC.getSeat(pSeat) : null;
    var pSpace = YC.param('space');
    if (seat) {
      fBld = seat.space_code;
      var sp = YC.getSpace(fBld);
      fFloor = floorOf(seat.parent_name, sp ? sp.name : '');
      fRoom = seat.parent_name;
      fSel = seat.seat_id;
    } else {
      fBld = YC.getSpace(pSpace) ? pSpace : '';
      var pFloor = YC.param('floor');
      if (fBld && floorsOf(fBld).indexOf(pFloor) >= 0) fFloor = pFloor;
    }
    renderFilter(); renderList(); renderTags(); renderPreview(); bindList();
  }
  function renderFilter() {
    var sb = el('p02-f-building');
    if (sb) {
      sb.innerHTML = '<option value="">全部楼宇</option>' + YC.getSpaces().map(function (sp) {
        return '<option value="' + esc(sp.code) + '"' + (sp.code === fBld ? ' selected' : '') + '>' + esc(sp.name) + '</option>';
      }).join('');
    }
    var sf = el('p02-f-floor');
    if (sf) {
      var fs = fBld ? floorsOf(fBld) : [];
      if (fs.indexOf(fFloor) < 0) fFloor = '全部';
      sf.innerHTML = '<option value="全部">全部楼层</option>' + fs.map(function (f) {
        return '<option value="' + esc(f) + '"' + (f === fFloor ? ' selected' : '') + '>' + esc(f) + '</option>';
      }).join('');
      sf.disabled = !fBld;
    }
    var sr = el('p02-f-room');
    if (sr) {
      var rooms = fBld ? roomsOf(fBld, fFloor) : [];
      if (fRoom !== '全部' && !rooms.some(function (g) { return g.name === fRoom; })) fRoom = '全部';
      sr.innerHTML = '<option value="全部">全部区域 / 教室</option>' + rooms.map(function (g) {
        return '<option value="' + esc(g.name) + '"' + (g.name === fRoom ? ' selected' : '') + '>' + esc(g.name) + '</option>';
      }).join('');
      sr.disabled = !fBld;
    }
    var ss = el('p02-f-status');
    if (ss) {
      ss.innerHTML = '<option value="全部">全部状态</option>' + YC.STATUS.map(function (s) {
        return '<option value="' + esc(s) + '"' + (s === fStatus ? ' selected' : '') + '>' + esc(s) + '</option>';
      }).join('');
    }
    var base = baseFiltered();
    FACETS.forEach(function (f) {
      var n = el('p02-facet-count-' + f[0]);
      if (n) n.textContent = base.filter(function (s) { return facetsOf(s)[f[0]]; }).length;
      var cb = el('p02-facet-' + f[0]);
      if (cb) cb.checked = !!fFacets[f[0]];
    });
  }
  function renderList() {
    var box = el('p02-seat-list');
    if (!box) return;
    var list = filtered();
    var base = baseFiltered();
    setText('p02-list-count', list.length);
    setText('p02-list-free', freeCount(list));
    var scope = fBld ? (YC.getSpace(fBld) || {}).name : '全部楼宇';
    setText('p02-list-summary', scope + (fFloor !== '全部' ? ' · ' + fFloor : '') + (fRoom !== '全部' ? ' · ' + fRoom : '') +
      ' · 共 ' + base.length + ' 个座位 · 当前筛选 ' + list.length + ' 席');
    if (!list.length) {
      box.innerHTML = '<div class="yc-empty">当前筛选条件下没有座位。<br><span class="yc-small">放宽设施分面或状态条件，或重置筛选。</span>' +
        '<div style="margin-top:12px"><button class="yc-btn yc-btn--sm" data-act="reset">重置筛选</button></div></div>';
      return;
    }
    var stars = YC.getStars();
    box.innerHTML = list.map(function (s) {
      return '<button class="p02-seat-row' + (s.seat_id === fSel ? ' is-selected' : '') + '" data-seat="' + esc(s.seat_id) + '">' +
        '<span class="p02-seat-id">' + (stars.indexOf(s.seat_id) >= 0 ? '<span class="p02-row-star">★</span>' : '') + esc(s.seat_id) + '</span>' +
        '<span class="p02-seat-place">' + esc(s.parent_name + (s.position ? ' · ' + s.position : '')) + '</span>' +
        '<span class="p02-seat-type">' + esc(s.type) + '</span>' +
        YC.tag(s.status) + '</button>';
    }).join('');
  }
  function renderTags() {
    var box = el('p02-tags');
    if (!box) return;
    var list = baseFiltered().filter(function (s) {
      var fc = facetsOf(s);
      for (var i = 0; i < FACETS.length; i++) if (fFacets[FACETS[i][0]] && !fc[FACETS[i][0]]) return false;
      return true;
    });
    box.innerHTML = '<span class="p02-tags-title">状态标签</span>' + YC.STATUS.map(function (st) {
      var n = list.filter(function (s) { return s.status === st; }).length;
      return '<button class="p02-tag-btn' + (fStatus === st ? ' is-active' : '') + '" data-status="' + esc(st) + '" title="点击按该状态筛选">' +
        YC.tag(st) + '<span class="p02-tag-count">' + n + '</span></button>';
    }).join('');
  }
  function renderPreview() {
    var box = el('p02-preview-body');
    if (!box) return;
    var s = fSel ? YC.getSeat(fSel) : null;
    if (!s) {
      box.innerHTML = '<div class="yc-empty">从上方列表点击一个座位，<br>查看设施、位置、状态与预约入口。</div>';
      return;
    }
    var sp = YC.getSpace(s.space_code);
    var starred = YC.getStars().indexOf(s.seat_id) >= 0;
    var raw = (s.facilities || '').split('/').filter(function (x) { return x; });
    var h = '<div class="p02-preview-head"><h2>' + esc(s.seat_id) + '</h2>' + YC.tag(s.status) +
      '<button class="yc-btn yc-btn--sm p02-star-btn' + (starred ? ' is-on' : '') + '" data-act="star">' + (starred ? '★ 已星标' : '☆ 加星标') + '</button></div>';
    h += '<dl class="p02-kv">' +
      '<dt>楼宇</dt><dd>' + esc(sp ? sp.name : s.space_name) + '</dd>' +
      '<dt>区域 / 教室</dt><dd>' + esc(s.parent_name) + '</dd>' +
      '<dt>位置</dt><dd>' + esc(s.position || '—') + ' · ' + esc(s.row) + ' ' + esc(s.row_index) + '</dd>' +
      '<dt>桌型</dt><dd>' + esc(s.type) + '</dd>' +
      '<dt>开放时段</dt><dd>' + esc(sp ? sp.hours : '—') + '</dd>' +
      '</dl>';
    h += '<div class="p02-preview-section">设施明细</div><div class="p02-chips">' +
      raw.map(function (f) { return '<span class="p02-chip">' + esc(f) + '</span>'; }).join('') + '</div>';
    h += '<div class="p02-preview-section">分面属性</div><div class="p02-chips">' +
      (facetLabels(s).length ? facetLabels(s).map(function (f) { return '<span class="p02-chip p02-chip--facet">' + esc(f) + '</span>'; }).join('') : '<span class="p02-chip">无附加分面</span>') + '</div>';
    h += '<div class="p02-actions">' +
      '<button class="yc-btn yc-btn--primary" data-act="book"' + (s.status === '空闲' ? '' : ' disabled') + '>预约此座位 →</button>' +
      '<a class="yc-btn" href="' + YC.pageHref('p02-01.html') + '?space=' + encodeURIComponent(s.space_code) + '&floor=' + encodeURIComponent(floorOf(s.parent_name, sp ? sp.name : '')) + '">在数字地图中查看</a>' +
      '</div>';
    if (s.status !== '空闲') h += '<p class="yc-hint" style="margin-top:10px">该座位当前为「' + esc(s.status) + '」，仅空闲座位可提交预约。</p>';
    box.innerHTML = h;
  }
  function resetFilters() {
    fBld = ''; fFloor = '全部'; fRoom = '全部'; fStatus = '全部'; fFacets = {};
    renderFilter(); renderList(); renderTags();
  }
  function bindList() {
    var sb = el('p02-f-building');
    if (sb) sb.addEventListener('change', function () {
      fBld = sb.value; fFloor = '全部'; fRoom = '全部';
      renderFilter(); renderList(); renderTags();
    });
    var sf = el('p02-f-floor');
    if (sf) sf.addEventListener('change', function () {
      fFloor = sf.value; fRoom = '全部';
      renderFilter(); renderList(); renderTags();
    });
    var sr = el('p02-f-room');
    if (sr) sr.addEventListener('change', function () {
      fRoom = sr.value;
      renderFilter(); renderList(); renderTags();
    });
    var ss = el('p02-f-status');
    if (ss) ss.addEventListener('change', function () {
      fStatus = ss.value;
      renderList(); renderTags();
    });
    FACETS.forEach(function (f) {
      var cb = el('p02-facet-' + f[0]);
      if (cb) cb.addEventListener('change', function () {
        fFacets[f[0]] = cb.checked;
        renderList(); renderTags();
      });
    });
    var reset = el('p02-f-reset');
    if (reset) reset.addEventListener('click', function () { resetFilters(); YC.toast('筛选已重置', 'success'); });
    var tags = el('p02-tags');
    if (tags) tags.addEventListener('click', function (e) {
      var b = e.target.closest('[data-status]');
      if (!b) return;
      fStatus = (fStatus === b.dataset.status) ? '全部' : b.dataset.status;
      renderFilter(); renderList(); renderTags();
    });
    var list = el('p02-seat-list');
    if (list) list.addEventListener('click', function (e) {
      if (e.target.closest('[data-act=reset]')) { resetFilters(); return; }
      var row = e.target.closest('[data-seat]');
      if (!row) return;
      fSel = row.dataset.seat;
      renderList(); renderPreview();
      if (window.innerWidth <= 900) el('p02-preview').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    var pv = el('p02-preview-body');
    if (pv) pv.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var s = YC.getSeat(fSel);
      if (!s) return;
      if (b.dataset.act === 'star') {
        var now = YC.toggleStar(s.seat_id);
        YC.toast(now.indexOf(s.seat_id) >= 0 ? '已加入星标空间：' + s.seat_id : '已移出星标空间：' + s.seat_id, 'success');
        renderList(); renderPreview();
      }
      if (b.dataset.act === 'book' && s.status === '空闲') {
        location.href = YC.pageHref('p02-03.html') + '?seat=' + encodeURIComponent(s.seat_id);
      }
    });
  }

  /* ============================================================
     P02-03 预约登记与确认
     ============================================================ */
  var bSeat = '', bStart = 0, bEnd = 0, bPanelRec = null, bJustBooked = false;
  function freeSeats() { return seats().filter(function (s) { return s.status === '空闲'; }); }
  function initBook() {
    var pSeat = YC.param('seat');
    var seat = pSeat ? YC.getSeat(pSeat) : null;
    bSeat = seat ? seat.seat_id : (freeSeats()[0] || {}).seat_id || '';
    var h = hoursOf(seat ? seat.space_code : (freeSeats()[0] || {}).space_code);
    var now = new Date();
    var rounded = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
    bStart = Math.max(h.open, Math.min(rounded, h.close - 30));
    if (steps().indexOf(bStart) < 0) bStart = h.open;
    bEnd = Math.min(bStart + 120, h.close);
    renderSeatSelect(); renderTimes(); renderContext(); renderConfirm(); renderSubmit();
    bPanelRec = YC.currentBooking();
    bJustBooked = false;
    renderPanel();
    bindBook();
  }
  function renderSeatSelect() {
    var sel = el('p02-b-seat');
    if (!sel) return;
    var free = freeSeats();
    var groups = uniq(free.map(function (s) { return s.space_code; }));
    var h = '<option value="">请选择空闲座位</option>';
    var cur = bSeat ? YC.getSeat(bSeat) : null;
    if (cur && cur.status !== '空闲') {
      h += '<option value="' + esc(cur.seat_id) + '" selected>' + esc(cur.seat_id + ' · ' + cur.status + '（不可预约）') + '</option>';
    }
    h += groups.map(function (code) {
      var sp = YC.getSpace(code);
      return '<optgroup label="' + esc(sp ? sp.name : code) + '">' +
        free.filter(function (s) { return s.space_code === code; }).map(function (s) {
          return '<option value="' + esc(s.seat_id) + '"' + (s.seat_id === bSeat ? ' selected' : '') + '>' +
            esc(s.seat_id + ' · ' + s.parent_name + (s.position ? ' · ' + s.position : '')) + '</option>';
        }).join('') + '</optgroup>';
    }).join('');
    sel.innerHTML = h;
  }
  function renderTimes() {
    var seat = bSeat ? YC.getSeat(bSeat) : null;
    var h = hoursOf(seat ? seat.space_code : '');
    var so = el('p02-b-start'), eo = el('p02-b-end');
    if (so) {
      var opts = steps().filter(function (m) { return m >= h.open && m <= h.close - 30; });
      if (opts.indexOf(bStart) < 0) bStart = opts[0] || h.open;
      so.innerHTML = opts.map(function (m) {
        return '<option value="' + m + '"' + (m === bStart ? ' selected' : '') + '>' + timeStr(m) + '</option>';
      }).join('');
    }
    if (eo) {
      var eopts = steps().filter(function (m) { return m > bStart && m <= h.close; });
      if (eopts.indexOf(bEnd) < 0) bEnd = eopts[0] || (bStart + 30);
      eo.innerHTML = eopts.map(function (m) {
        return '<option value="' + m + '"' + (m === bEnd ? ' selected' : '') + '>' + timeStr(m) + '</option>';
      }).join('');
    }
    setText('p02-b-hours', '开放时段 ' + timeStr(h.open) + '–' + timeStr(h.close) + ' · 30 分钟步长');
  }
  function bookError() {
    var seat = bSeat ? YC.getSeat(bSeat) : null;
    if (!seat) return '请先选择一个空闲座位。';
    if (seat.status !== '空闲') return '座位 ' + seat.seat_id + ' 当前为「' + seat.status + '」，仅空闲座位可预约。';
    if (bEnd <= bStart) return '结束时间需晚于开始时间。';
    if (bEnd - bStart > 120) return '单次预约最多 2 小时，请缩短时段。';
    var h = hoursOf(seat.space_code);
    if (bStart < h.open || bEnd > h.close) return '时段超出该空间开放窗口。';
    return '';
  }
  function renderContext() {
    var box = el('p02-context');
    if (!box) return;
    var s = bSeat ? YC.getSeat(bSeat) : null;
    if (!s) { box.innerHTML = '当前选择：<strong>尚未选择座位</strong> · 请在左侧选择空闲座位'; return; }
    var sp = YC.getSpace(s.space_code);
    box.innerHTML = '当前选择：<strong>' + esc(s.seat_id) + '</strong> · ' + esc((sp ? sp.name : s.space_name) + ' ' + s.parent_name) +
      (s.position ? ' · ' + esc(s.position) : '') + ' · ' + facetLabels(s).map(function (f) { return esc(f); }).join(' · ');
  }
  function renderConfirm() {
    var box = el('p02-confirm-body');
    if (!box) return;
    var s = bSeat ? YC.getSeat(bSeat) : null;
    if (!s) {
      box.innerHTML = '<div class="yc-empty">选择座位后，此处汇总预约信息供核对。</div>';
      return;
    }
    var sp = YC.getSpace(s.space_code);
    box.innerHTML = '<div class="p02-confirm-box"><dl class="p02-kv">' +
      '<dt>座位</dt><dd><strong class="p02-num">' + esc(s.seat_id) + '</strong>' + YC.tag(s.status) + '</dd>' +
      '<dt>楼宇楼层</dt><dd>' + esc((sp ? sp.name : s.space_name) + ' · ' + floorOf(s.parent_name, sp ? sp.name : '')) + '</dd>' +
      '<dt>区域位置</dt><dd>' + esc(s.parent_name + (s.position ? ' · ' + s.position : '')) + '</dd>' +
      '<dt>桌型</dt><dd>' + esc(s.type) + '</dd>' +
      '<dt>时段</dt><dd><strong class="p02-num">' + timeStr(bStart) + ' – ' + timeStr(bEnd) + '</strong>（' + ((bEnd - bStart) / 60) + ' 小时）</dd>' +
      '<dt>预约人</dt><dd>' + esc(bookerName()) + '</dd>' +
      '<dt>签到保留</dt><dd>提交成功后 30 分钟内需签到</dd>' +
      '</dl>' +
      '<div class="p02-chips">' + (s.facilities || '').split('/').filter(function (x) { return x; })
        .map(function (f) { return '<span class="p02-chip">' + esc(f) + '</span>'; }).join('') + '</div></div>';
  }
  function renderSubmit() {
    var btn = el('p02-b-submit');
    var block = bookError();
    var errEl = el('p02-b-error');
    var just = bJustBooked && bPanelRec && bSeat === bPanelRec.seat_id && block.indexOf('仅空闲座位可预约') >= 0;
    if (errEl) {
      if (just) {
        errEl.className = 'yc-hint';
        errEl.textContent = '本次预约已提交（编号 ' + bPanelRec.id + '），座位已转为「已预约」；保留倒计时见下方成功面板。';
        errEl.hidden = false;
      } else {
        errEl.className = 'yc-error-text';
        errEl.textContent = block;
        errEl.hidden = !block;
      }
    }
    if (btn) btn.disabled = !!block;
    var active = YC.currentBooking();
    var warn = el('p02-b-active-warn');
    if (warn) {
      warn.hidden = !active;
      if (active) warn.innerHTML = '已有有效预约 <strong>' + esc(active.seat_id) + '</strong> 保留中，新预约将另行保留 30 分钟。';
    }
  }
  function renderPanel() {
    var sec = el('p02-success');
    if (!sec) return;
    stopCountdowns();
    var rec = bPanelRec;
    if (!rec) { sec.hidden = true; sec.innerHTML = ''; return; }
    var expired = rec.status === 'expired';
    sec.hidden = false;
    sec.className = 'yc-card p02-success p02-rise' + (expired ? ' p02-success--expired' : '');
    var seat = YC.getSeat(rec.seat_id);
    var h = '<div class="p02-success-head"><h2>' + (expired ? '预约已超时释放' : (bJustBooked ? '✓ 预约成功' : '当前有效预约')) + '</h2>' +
      (seat ? YC.tag(seat.status) : '') + '</div>';
    h += '<div class="p02-success-grid"><dl class="p02-kv">' +
      '<dt>预约编号</dt><dd class="p02-num">' + esc(rec.id) + '</dd>' +
      '<dt>座位</dt><dd><strong class="p02-num">' + esc(rec.seat_id) + '</strong>' + esc(seat ? ' · ' + seat.parent_name : '') + '</dd>' +
      '<dt>预约时段</dt><dd class="p02-num">' + esc(rec.start) + ' – ' + esc(rec.end) + '</dd>' +
      '<dt>预约人</dt><dd>' + esc(bookerName()) + '</dd>' +
      '<dt>保留截止</dt><dd><strong class="p02-num">' + clockStr(deadlineOf(rec)) + '</strong>' + (expired ? '（已过期）' : ' 前需签到') + '</dd>' +
      '</dl>';
    if (expired) {
      h += '<div class="p02-success-count"><span class="yc-countdown yc-countdown--danger">00:00</span>' +
        '<span class="yc-hint">座位已恢复空闲 · 信用积分 -1（预约超时未签到）</span></div>';
    } else {
      h += '<div class="p02-success-count"><span class="yc-hint">签到倒计时</span>' +
        '<span class="yc-countdown" id="p02-success-cd">30:00</span>' +
        '<span class="yc-hint">超时自动释放座位并扣 1 信用积分</span></div>';
    }
    h += '</div><div class="p02-success-foot">';
    if (!expired) {
      h += '<a class="yc-btn yc-btn--primary" href="' + YC.pageHref('p03.html') + '?seat=' + encodeURIComponent(rec.seat_id) + '">去签到 →</a>';
    } else {
      h += '<a class="yc-btn yc-btn--primary" href="' + YC.pageHref('p02-02.html') + '">重新选座预约</a>';
    }
    h += '<a class="yc-btn" href="' + YC.pageHref('p02.html') + '">返回模块</a>' +
      '<a class="yc-btn" href="' + YC.BASE + 'index.html">返回首页</a></div>';
    sec.innerHTML = h;
    if (!expired) {
      runCountdown(el('p02-success-cd'), rec, function () {
        if (markExpired(rec)) YC.toast('预约 ' + rec.id + ' 超时未签到，座位已恢复空闲', 'warning');
        bPanelRec = rec;
        bJustBooked = false;
        renderPanel(); renderSeatSelect(); renderSubmit(); renderContext(); renderConfirm();
      });
    }
  }
  function bindBook() {
    var sel = el('p02-b-seat');
    if (sel) sel.addEventListener('change', function () {
      bSeat = sel.value;
      var seat = bSeat ? YC.getSeat(bSeat) : null;
      var h = hoursOf(seat ? seat.space_code : '');
      if (bStart < h.open || bStart > h.close - 30) bStart = h.open;
      if (bEnd > h.close || bEnd <= bStart) bEnd = Math.min(bStart + 120, h.close);
      renderTimes(); renderContext(); renderConfirm(); renderSubmit();
    });
    var so = el('p02-b-start');
    if (so) so.addEventListener('change', function () {
      bStart = +so.value;
      if (bEnd <= bStart || bEnd - bStart > 120) bEnd = Math.min(bStart + 120, hoursOf((YC.getSeat(bSeat) || {}).space_code).close);
      renderTimes(); renderConfirm(); renderSubmit();
    });
    var eo = el('p02-b-end');
    if (eo) eo.addEventListener('change', function () {
      bEnd = +eo.value;
      renderConfirm(); renderSubmit();
    });
    var btn = el('p02-b-submit');
    if (btn) btn.addEventListener('click', function () {
      var err = bookError();
      if (err) { YC.toast(err, 'warning'); renderSubmit(); return; }
      var rec = YC.book(bSeat, timeStr(bStart), timeStr(bEnd));
      bPanelRec = rec;
      bJustBooked = true;
      YC.toast('预约成功：' + rec.seat_id + ' · 保留至 ' + clockStr(deadlineOf(rec)), 'success');
      renderSeatSelect(); renderSubmit(); renderContext(); renderConfirm(); renderPanel();
      el('p02-success').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* ---------- 启动 ---------- */
  sweepExpired();
  if (PAGE === 'P02') renderHome();
  if (PAGE === 'P02-01') initMap();
  if (PAGE === 'P02-02') initList();
  if (PAGE === 'P02-03') initBook();
})();