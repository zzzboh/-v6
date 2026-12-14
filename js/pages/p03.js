/* ============================================================
   p03.js — 座位使用管理 P03（一页两态）私有脚本
   负责人：刘珣。状态机：未签到 → 使用中 → 临时保留 → 使用中 → 结束使用
   · 状态源：localStorage yc-checkin（YC.read(YC.STORE_KEYS.CHECKIN)）
   · ?state=signed|unsigned 仅为演示视角：无记录时 signed 播种一条带 demo
     标记的模拟记录（座位=当前预约座位或首个使用中座位），unsigned 清除
     演示记录；真实记录（无 demo 标记）一旦存在始终优先于演示参数。
   · 临时离座时限：常规 60 分钟；期末周 30 分钟（公告 CW-GG-005）。
   · 倒计时由 leaveUntil 重算，刷新后继续；超时自动释放并扣减信用积分。
   ============================================================ */

(function () {
  'use strict';
  var YC = window.YC;
  if (!YC) return;
  var D = window.YC_DATA || {};
  var K = YC.STORE_KEYS;
  var S_TRAIL = 'yc-p03-trail';      // sessionStorage：本次会话状态留痕
  var S_RECEIPT = 'yc-p03-receipt';  // sessionStorage：结束使用 / 超时释放回执
  var CIRC = 326.73;                 // 倒计时圆环周长（r=52）
  var timers = [];                   // 每次重渲染前统一清理，杜绝重复计时器

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function sessionRead(key, fallback) {
    try { var v = sessionStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function sessionWrite(key, val) { try { sessionStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  function sessionRemove(key) { try { sessionStorage.removeItem(key); } catch (e) {} }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function scrollTo(el) {
    if (el) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  }
  function sec(block) { return document.querySelector('[data-block="' + block + '"]'); }
  function setHidden(el, hidden) { if (el) el.classList.toggle('yc-hidden', !!hidden); }

  /* ---------- 期末周判定（公告 CW-GG-005） ---------- */
  function finalsWeek() {
    var list = D.notices || [];
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (n.id !== 'CW-GG-005') continue;
      var text = (n.category || '') + (n.title || '') + (n.summary || '');
      if (text.indexOf('期末') >= 0) return true;
    }
    return false;
  }
  function leaveLimit() { return finalsWeek() ? 30 : 60; }

  /* ---------- 记录与预约 ---------- */
  function readRec() { return YC.read(K.CHECKIN, null); }
  function bookingFor(seatId) {
    var list = YC.read(K.BOOKINGS, []);
    var match = list.filter(function (b) { return b.seat_id === seatId; });
    return match.filter(function (b) { return b.status === 'active' || b.status === 'checked-in'; })[0] || match[0] || null;
  }
  function trail(text, kind) {
    var list = sessionRead(S_TRAIL, []);
    list.unshift({ at: Date.now(), text: text, kind: kind || 'info' });
    if (list.length > 40) list.length = 40;
    sessionWrite(S_TRAIL, list);
  }

  /* ---------- 演示视角 ---------- */
  function seedDemo() {
    var b = YC.currentBooking();
    var seats = YC.getSeats();
    var seatId = b ? b.seat_id : '';
    if (!seatId) {
      var using = seats.filter(function (s) { return s.status === '使用中'; })[0];
      var free = seats.filter(function (s) { return s.status === '空闲'; })[0];
      seatId = (using || free || seats[0]).seat_id;
    }
    var prev = (YC.getSeat(seatId) || {}).status;
    YC.write(K.CHECKIN, {
      seat_id: seatId, state: 'using',
      startAt: Date.now() - 42 * 60000, leaveUntil: null,
      demo: true, demoPrev: prev
    });
    YC.setSeatStatus(seatId, '使用中');
    trail('演示签到：' + seatId + ' 转为使用中（?state=signed 生成）', 'info');
  }
  function clearDemo() {
    var rec = readRec();
    if (rec && rec.demo) {
      if (rec.demoPrev) YC.setSeatStatus(rec.seat_id, rec.demoPrev);
      YC.remove(K.CHECKIN);
      trail('清除演示签到记录，回到未签到视角', 'info');
    }
  }
  function resolveState() {
    var rec = readRec();
    var st = YC.param('state');
    if (rec && !rec.demo) {
      return { rec: rec, demo: false, note: st === 'unsigned' ? 'real' : '' };
    }
    if (st === 'signed') {
      if (!rec) seedDemo();
      return { rec: readRec(), demo: true, note: 'demo' };
    }
    if (st === 'unsigned') {
      if (rec && rec.demo) clearDemo();
      return { rec: null, demo: false, note: '' };
    }
    return { rec: rec, demo: !!(rec && rec.demo), note: rec && rec.demo ? 'demo' : '' };
  }

  /* ---------- 超时自动释放 ---------- */
  function doRelease(rec) {
    YC.setSeatStatus(rec.seat_id, '空闲');
    YC.remove(K.CHECKIN);
    YC.addCredit(-1, '临时离座超时未返回');
    sessionWrite(S_RECEIPT, {
      kind: 'timeout', seat: rec.seat_id,
      minutes: Math.round((Date.now() - rec.startAt) / 60000),
      delta: -1, at: Date.now()
    });
    trail('临时离座超时未返回：座位自动释放为空闲，信用积分 -1', 'error');
    YC.toast('临时离座超时未返回：座位已自动释放为空闲，信用积分 -1', 'error');
  }

  /* ---------- 计时器管理 ---------- */
  function stopTimers() {
    for (var i = 0; i < timers.length; i++) {
      if (typeof timers[i] === 'function') timers[i]();
      else clearInterval(timers[i]);
    }
    timers = [];
  }
  function tick() {
    var rec = readRec();
    if (!rec) return;
    var used = document.getElementById('p03-used');
    if (used) {
      var m = Math.floor((Date.now() - rec.startAt) / 60000);
      used.textContent = m < 1 ? '不足 1 分钟' : m + ' 分钟';
    }
    if (rec.state === 'away' && rec.leaveUntil) {
      var remain = rec.leaveUntil - Date.now();
      var total = (rec.leaveMinutes || leaveLimit()) * 60000;
      var frac = Math.max(0, Math.min(1, remain / total));
      var bar = document.getElementById('p03-ring-bar');
      if (bar) bar.setAttribute('stroke-dashoffset', (CIRC * (1 - frac)).toFixed(2));
      var box = document.getElementById('p03-timerbox');
      if (box) {
        box.classList.toggle('p03-timerbox--danger', remain < 60000);
        box.classList.toggle('p03-timerbox--warn', remain >= 60000 && remain < 300000);
      }
      var note = document.getElementById('p03-timer-note');
      if (note) {
        note.textContent = remain < 60000
          ? '剩余不足 1 分钟：超时将自动释放座位并扣减 1 星！'
          : (remain < 300000
            ? '剩余不足 5 分钟，请尽快返回并点击返回确认。'
            : '剩余不足 5 分钟进入预警，不足 1 分钟告急；超时自动释放并扣减 1 星。');
      }
    }
  }
  function onExpire() {
    var rec = readRec();
    if (!rec || rec.state !== 'away') return;
    doRelease(rec);
    render();
  }
  function startCountdown(rec) {
    var el = document.getElementById('p03-timer');
    var secs = Math.max(0, Math.ceil((rec.leaveUntil - Date.now()) / 1000));
    if (el) el.textContent = pad(Math.floor(secs / 60)) + ':' + pad(secs % 60);  // 首帧即显示，避免空白 00:00
    timers.push(YC.countdown(el, secs, onExpire));   // 数字与到点回调
    timers.push(setInterval(tick, 1000));           // 圆环 / 预警阈值（5 分钟 / 1 分钟）
    tick();
  }

  /* ---------- 演示二维码（确定性伪随机占位图） ---------- */
  function qrSVG(seedStr) {
    var h = 2166136261, i;
    for (i = 0; i < seedStr.length; i++) { h = ((h ^ seedStr.charCodeAt(i)) * 16777619) >>> 0; }
    var s = h >>> 0;
    function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    var p = ['<svg viewBox="0 0 84 84" role="img" aria-label="座位二维码演示占位图">'];
    function finder(x, y) {
      p.push('<rect x="' + x + '" y="' + y + '" width="28" height="28" fill="var(--yc-primary)"/>');
      p.push('<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="20" height="20" fill="var(--yc-surface)"/>');
      p.push('<rect x="' + (x + 8) + '" y="' + (y + 8) + '" width="12" height="12" fill="var(--yc-primary)"/>');
    }
    for (var r = 0; r < 21; r++) {
      for (var c = 0; c < 21; c++) {
        var inFinder = (r < 7 && c < 7) || (r < 7 && c >= 14) || (r >= 14 && c < 7);
        if (inFinder) continue;
        var on = (r === 6 || c === 6) ? ((r + c) % 2 === 0) : rnd() < 0.44;
        if (on) p.push('<rect x="' + (c * 4) + '" y="' + (r * 4) + '" width="4" height="4" fill="var(--yc-text)" opacity=".82"/>');
      }
    }
    finder(0, 0); finder(56, 0); finder(0, 56);
    p.push('</svg>');
    return p.join('');
  }

  /* ---------- 状态带 ---------- */
  function renderRibbon(rec, st) {
    var el = document.getElementById('p03-ribbon');
    if (!el) return;
    var away = !!(rec && rec.state === 'away');
    var stateText = rec ? (away ? '临时离座' : '使用中') : '未签到';
    var seat = rec ? YC.getSeat(rec.seat_id) : null;
    var b = YC.currentBooking();
    var sub = rec
      ? (seat ? seat.seat_id + ' · ' + seat.parent_name : rec.seat_id)
      : (b ? '预约待签到 · ' + b.seat_id : '暂无进行中的签到或预约');
    var steps = ['未签到', '使用中', '临时离座', '结束使用'];
    var idx = rec ? (away ? 2 : 1) : 0;
    var html = '' +
      '<div class="p03-seal' + (away ? ' p03-seal--away' : '') + '" aria-hidden="true">' + (rec ? (away ? '离' : '用') : '未') + '</div>' +
      '<div class="p03-ribbon-state"><strong>当前状态：' + stateText + '</strong><span>' + esc(sub) + '</span></div>' +
      '<ol class="p03-steps">' + steps.map(function (s, i) {
        return '<li class="' + (i < idx ? 'is-done' : (i === idx ? 'is-now' : '')) + '"><i></i>' + s + '</li>';
      }).join('') + '</ol>' +
      '<div class="p03-demo"><span class="p03-demo-label">演示视角</span>' +
        '<a href="' + YC.pageHref('p03.html') + '?state=unsigned" class="' + (rec ? '' : 'is-active') + '">未签到</a>' +
        '<a href="' + YC.pageHref('p03.html') + '?state=signed" class="' + (rec ? 'is-active' : '') + '">已签到</a>' +
      '</div>';
    if (st.note === 'demo') {
      html += '<p class="p03-ribbon-note">当前为 ?state=signed 生成的演示签到记录，仅保存在本机浏览器。' +
        '<a href="' + YC.pageHref('p03.html') + '?state=unsigned">清除演示记录 →</a></p>';
    } else if (st.note === 'real') {
      html += '<p class="p03-ribbon-note">检测到真实签到记录，优先于演示参数 ?state=unsigned；结束使用后即可切换视角。</p>';
    }
    el.innerHTML = html;
  }

  /* ---------- 状态留痕 ---------- */
  function trailHTML() {
    var list = sessionRead(S_TRAIL, []);
    var body = list.length
      ? '<ul class="p03-trail p03-scroll">' + list.map(function (t) {
          return '<li data-kind="' + esc(t.kind) + '"><time>' + fmtTime(t.at) + '</time><i></i><span>' + esc(t.text) + '</span></li>';
        }).join('') + '</ul>'
      : '<div class="p03-trail"><p class="p03-trail-empty">本次会话暂无状态变更留痕，签到后的每一步都会记录在此。</p></div>';
    return '<div class="p03-trail-wrap"><div class="p03-trail-title">状态留痕 · 本次会话</div>' + body + '</div>';
  }

  /* ---------- P03-01 状态卡 ---------- */
  function renderStatus(rec) {
    var el = document.getElementById('p03-status');
    if (!el) return;
    var html = '';
    if (rec) {
      var seat = YC.getSeat(rec.seat_id) || {};
      var bk = bookingFor(rec.seat_id);
      var away = rec.state === 'away';
      var fac = String(seat.facilities || '').split('/').filter(function (x) { return x; });
      html += '<div class="p03-ticket">' +
        '<div class="p03-ticket-main">' +
          '<div class="p03-seat-id">' + esc(seat.seat_id || rec.seat_id) + '</div>' +
          '<p class="p03-seat-room">' + esc(seat.space_name || '') + ' · ' + esc(seat.parent_name || '') + '</p>' +
          '<div class="p03-chips">' +
            (seat.position ? '<span class="p03-chip p03-chip--pos">' + esc(seat.position) + '</span>' : '') +
            (seat.type ? '<span class="p03-chip">' + esc(seat.type) + '</span>' : '') +
            fac.map(function (f) { return '<span class="p03-chip">' + esc(f) + '</span>'; }).join('') +
          '</div>' +
        '</div>' +
        '<dl class="p03-ticket-meta">' +
          '<div><dt>预约时段</dt><dd>' + (bk ? esc(bk.start) + ' – ' + esc(bk.end) : '现场使用') + '</dd></div>' +
          '<div><dt>签到时间</dt><dd class="p03-num">' + fmtTime(rec.startAt) + '</dd></div>' +
          '<div><dt>本次已使用</dt><dd><span class="p03-num" id="p03-used">…</span></dd></div>' +
          '<div><dt>当前状态</dt><dd><span class="p03-state-prose ' + (away ? 'p03-state-prose--away' : 'p03-state-prose--using') + '">' +
            (away ? '临时离座' : '使用中') + '</span>' + YC.tag(seat.status) + '</dd></div>' +
        '</dl></div>';
    } else {
      var b = YC.currentBooking();
      var bs = b ? YC.getSeat(b.seat_id) : null;
      html += '<div class="p03-guide">' +
        '<div class="p03-guide-prose">' +
          (bs
            ? '当前<strong>未签到</strong>。已预约座位 <strong>' + esc(bs.seat_id) + '</strong>（' + esc(bs.parent_name) + '），预约时段 ' +
              esc(b.start) + ' – ' + esc(b.end) + ' ' + YC.tag(bs.status) + ' 请在预约开始后 30 分钟内完成签到。'
            : '当前<strong>未签到</strong>，也没有进行中的预约。可先到数字地图查看各楼宇空闲分布，或直接登记一个时段。') +
        '</div>' +
        (bs ? '<div class="p03-guide-actions"><button class="yc-btn yc-btn--primary" data-act="goto-checkin">去签到</button>' +
          '<a class="yc-btn" href="' + YC.pageHref('p02-03.html') + '?seat=' + encodeURIComponent(bs.seat_id) + '">查看预约登记</a></div>' : '') +
        '<div class="p03-guide-links">' +
          '<a class="p03-guide-link" href="' + YC.pageHref('p02-01.html') + '"><strong>数字地图展示<span>→</span></strong><small>按楼宇楼层查看空闲色块与拥挤度</small></a>' +
          '<a class="p03-guide-link" href="' + YC.pageHref('p02-03.html') + '"><strong>预约登记与确认<span>→</span></strong><small>选择时段、核对信息并提交预约</small></a>' +
        '</div></div>';
    }
    el.innerHTML = html + trailHTML();
  }

  /* ---------- P03-02 签到操作区 ---------- */
  function eligibleSeats() {
    return YC.getSeats().filter(function (s) { return s.status === '空闲' || s.status === '已预约'; })
      .sort(function (a, b) {
        if (a.status !== b.status) return a.status === '已预约' ? -1 : 1;
        return a.seat_id < b.seat_id ? -1 : 1;
      });
  }
  function renderCheckin(rec) {
    var el = document.getElementById('p03-checkin');
    if (!el) return;
    if (rec) { el.innerHTML = ''; return; }
    var list = eligibleSeats();
    var paramSeat = YC.param('seat');
    var b = YC.currentBooking();
    var def = '';
    var i;
    for (i = 0; i < list.length; i++) if (list[i].seat_id === paramSeat) def = paramSeat;
    if (!def && b) for (i = 0; i < list.length; i++) if (list[i].seat_id === b.seat_id) def = b.seat_id;
    if (!def && list.length) def = list[0].seat_id;
    var groups = [];
    list.forEach(function (s) {
      var g = groups.filter(function (x) { return x.code === s.space_code; })[0];
      if (!g) { g = { code: s.space_code, name: s.space_name, seats: [] }; groups.push(g); }
      g.seats.push(s);
    });
    var opts = groups.map(function (g) {
      return '<optgroup label="' + esc(g.name) + '（' + g.seats.length + '）">' + g.seats.map(function (s) {
        return '<option value="' + esc(s.seat_id) + '"' + (s.seat_id === def ? ' selected' : '') + '>' +
          esc(s.seat_id) + ' · ' + esc(s.status) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    el.innerHTML = '' +
      '<div class="p03-checkin">' +
        '<div class="p03-qr">' +
          '<div id="p03-qr-art">' + qrSVG(def || 'YC') + '</div>' +
          '<span class="p03-qr-seat" id="p03-qr-seat">' + esc(def) + '</span>' +
          '<span class="p03-qr-cap">演示二维码占位 · 扫码即模拟到座</span>' +
          '<button class="yc-btn yc-btn--primary yc-btn--block" data-act="scan">模拟扫码签到</button>' +
        '</div>' +
        '<form id="p03-manual-form" class="yc-form p03-manual" novalidate>' +
          '<div class="yc-field"><label for="p03-seat-select">选择座位（已预约 / 空闲）</label>' +
            '<select id="p03-seat-select">' + opts + '</select></div>' +
          '<div class="yc-field"><label for="p03-seat-input">手动输入座位编号</label>' +
            '<input id="p03-seat-input" type="text" placeholder="如 J1A-R1-01" autocomplete="off">' +
            '<span class="yc-hint">编号须真实存在，且座位为空闲或已预约方可签到。</span></div>' +
          '<p class="yc-error-text yc-hidden" id="p03-manual-err" role="alert"></p>' +
          '<div class="p03-manual-actions"><button type="submit" class="yc-btn yc-btn--primary">手动签到</button>' +
            '<span class="yc-hint">签到成功后座位转为使用中。</span></div>' +
        '</form>' +
      '</div>' +
      '<div class="p03-window"><strong>签到窗口：</strong>预约开始后 30 分钟内完成签到，超时座位将自动释放。签到失败四步排查：' +
        '<ol><li>核对座位编号与桌面二维码是否一致；</li><li>确认当前处于预约时段内；</li><li>刷新页面或切换网络后重试扫码；</li>' +
        '<li>仍失败请联系值班志愿者协助（<a href="' + YC.pageHref('p07.html') + '">志愿者工作台</a>）。</li></ol></div>';
  }

  /* ---------- P03-03 离座倒计时 ---------- */
  function renderAway(rec) {
    var el = document.getElementById('p03-away');
    if (!el) return;
    if (!rec) { el.innerHTML = ''; return; }
    var limit = leaveLimit();
    var finals = finalsWeek();
    var chips = '<div class="p03-limit-chips">' +
      '<span class="p03-limit-chip' + (finals ? '' : ' is-active') + '">常规 60 分钟</span>' +
      '<span class="p03-limit-chip' + (finals ? ' is-active' : '') + '">期末周 30 分钟</span></div>';
    if (rec.state !== 'away') {
      el.innerHTML = chips +
        '<p class="p03-away-prose">发起临时离座后座位转为<strong>临时保留</strong>，保留期内他人不可预约；返回后请点击「返回确认」恢复使用中。本次保留上限 <strong>' + limit + ' 分钟</strong>' + (finals ? '（期末周，公告 CW-GG-005）' : '') + '。</p>' +
        '<button class="yc-btn yc-btn--primary" data-act="leave">发起临时离座</button>';
      return;
    }
    var seat = YC.getSeat(rec.seat_id) || {};
    var total = (rec.leaveMinutes || limit) * 60000;
    var frac = Math.max(0, Math.min(1, (rec.leaveUntil - Date.now()) / total));
    el.innerHTML = chips +
      '<div class="p03-timerbox" id="p03-timerbox">' +
        '<div class="p03-ring">' +
          '<svg viewBox="0 0 120 120" aria-hidden="true">' +
            '<circle class="p03-ring-track" cx="60" cy="60" r="52"></circle>' +
            '<circle class="p03-ring-bar" id="p03-ring-bar" cx="60" cy="60" r="52" stroke-dasharray="' + CIRC + '" stroke-dashoffset="' + (CIRC * (1 - frac)).toFixed(2) + '"></circle>' +
          '</svg>' +
          '<div class="p03-ring-center"><span class="yc-countdown" id="p03-timer">00:00</span><span class="p03-ring-label">剩余保留时间</span></div>' +
        '</div>' +
        '<div class="p03-timer-side">' +
          '<dl>' +
            '<div><dt>返回截止</dt><dd>' + fmtTime(rec.leaveUntil) + '</dd></div>' +
            '<div><dt>保留上限</dt><dd>' + (rec.leaveMinutes || limit) + ' 分钟</dd></div>' +
            '<div><dt>座位状态</dt><dd>' + YC.tag(seat.status) + '</dd></div>' +
          '</dl>' +
          '<button class="yc-btn yc-btn--primary" data-act="return">返回确认</button>' +
          '<p class="p03-timer-note" id="p03-timer-note">剩余不足 5 分钟进入预警，不足 1 分钟告急；超时自动释放并扣减 1 星。</p>' +
        '</div>' +
      '</div>';
  }

  /* ---------- P03-04 结束使用与回执 ---------- */
  function renderEnd(rec) {
    var el = document.getElementById('p03-end');
    if (!el) return;
    var receipt = sessionRead(S_RECEIPT, null);
    if (rec) {
      el.innerHTML =
        '<ul class="p03-end-notes">' +
          '<li>结束使用后座位立即释放为<strong>空闲</strong>，他人可预约；</li>' +
          '<li>系统记录本次使用时长，并记履约一次：<strong>信用积分 +1</strong>；</li>' +
          '<li>未结束使用即离场且长时间无人返回，可按<strong>异常占座</strong>判定；</li>' +
          '<li>桌面遗留物品请走协助申请，勿自行移动他人财物。</li>' +
        '</ul>' +
        '<button class="yc-btn yc-btn--primary" data-act="end">结束使用</button>';
      return;
    }
    if (!receipt) { el.innerHTML = ''; return; }
    var neg = receipt.delta < 0;
    el.innerHTML = '<div class="p03-receipt' + (neg ? ' p03-receipt--warn' : '') + '">' +
      '<h3>' + (neg ? '临时离座超时，座位已自动释放' : '本次使用已闭环') + '</h3>' +
      '<div class="p03-receipt-line">' +
        '<span class="p03-receipt-big">' + receipt.minutes + '<small> 分钟使用时长</small></span>' +
        '<span class="p03-delta' + (neg ? ' p03-delta--neg' : '') + '">' + (neg ? '信用积分 -1' : '信用积分 +1') + '</span>' +
      '</div>' +
      '<p>座位 <strong>' + esc(receipt.seat) + '</strong> 已释放为空闲 ' + YC.tag('空闲') +
        (neg ? '，记违约一次；如有异议可在信用与记录中申诉。' : '，履约记录已写入信用明细。') + '</p>' +
      '<div class="p03-receipt-links">' +
        '<a class="yc-btn yc-btn--sm" href="' + YC.pageHref('p05-02.html') + '">信用与记录</a>' +
        '<a class="yc-btn yc-btn--sm" href="' + YC.pageHref('p02-01.html') + '">再找一座</a>' +
        '<button class="yc-btn yc-btn--ghost yc-btn--sm" data-act="receipt-dismiss">收起回执</button>' +
      '</div></div>';
  }

  /* ---------- P03-05 规则提醒 ---------- */
  function renderRules() {
    var el = document.getElementById('p03-rules');
    if (!el) return;
    var limit = leaveLimit();
    var finals = finalsWeek();
    var rules = [
      ['warn', '临时离座时限', '常规 60 分钟；期末周按公告缩短至 30 分钟。当前生效：<strong>' + limit + ' 分钟</strong>' +
        (finals ? '（期末周）' : '（常规）') + '。<a href="' + YC.pageHref('p04-01.html') + '?id=CW-GG-005">查看公告 CW-GG-005</a>'],
      ['error', '超时自动释放并扣减星级', '临时离座超时未返回确认，座位自动恢复空闲，记违约一次并扣减 1 星（信用积分 -1）。'],
      ['error', '异常占座判定要点', '以物品长期占用座位、未结束使用即离场且长时间无人返回等情形，经志愿者核实按异常占座判定，扣减 2 星；遗留物品请提交协助申请。<a href="' + YC.pageHref('p04-02.html') + '">遗留物品服务</a>'],
      ['ok', '结束使用加分', '正常结束使用记履约一次，信用积分 +1，累计提升星级。<a href="' + YC.pageHref('p05-02.html') + '">信用与记录</a>'],
      ['warn', '签到窗口', '预约开始后 30 分钟内完成签到，超时座位自动释放并记违约。']
    ];
    var fix = { 0: '按时签到、正常结束使用履约', 4: '被核实为异常占座' };
    var cr = D.creditsRules || [];
    var html = '<ol class="p03-rules">' + rules.map(function (r, i) {
      return '<li data-tone="' + r[0] + '"><span class="p03-rules-no">' + (i + 1) + '</span><div><h3>' + r[1] + '</h3><p>' + r[2] + '</p></div></li>';
    }).join('') + '</ol>' +
    '<div class="p03-credits-title">信用积分规则速览 · CW-GZ-007/008</div>' +
    '<div class="p03-credits"><div class="p03-credits-row p03-credits-row--head"><span>行为</span><span>积分</span><span>说明</span></div>' +
    cr.map(function (r, i) {
      var behavior = fix[i] || r.behavior;
      var cls = r.effect > 0 ? 'p03-effect--pos' : (r.effect < 0 ? 'p03-effect--neg' : 'p03-effect--zero');
      return '<div class="p03-credits-row"><span>' + esc(behavior) + '</span><span class="p03-effect ' + cls + '">' +
        (r.effect > 0 ? '+' : '') + r.effect + '</span><span>' + esc(r.note) + '</span></div>';
    }).join('') + '</div>';
    el.innerHTML = html;
  }

  /* ---------- 主渲染 ---------- */
  function render() {
    stopTimers();
    var st = resolveState();
    var rec = st.rec;
    if (rec && rec.state === 'away' && rec.leaveUntil && rec.leaveUntil <= Date.now()) {
      doRelease(rec);
      rec = null;
      st = { rec: null, demo: false, note: '' };
    }
    renderRibbon(rec, st);
    renderStatus(rec);
    renderCheckin(rec);
    renderAway(rec);
    renderEnd(rec);
    renderRules();
    setHidden(sec('P03-02'), !!rec);
    setHidden(sec('P03-03'), !rec);
    setHidden(sec('P03-04'), !rec && !sessionRead(S_RECEIPT, null));
    if (rec && rec.state === 'away') startCountdown(rec);
    else tick();
  }

  /* ---------- 交互 ---------- */
  function fail(msg) {
    var err = document.getElementById('p03-manual-err');
    if (err) { err.textContent = msg; err.classList.remove('yc-hidden'); }
    YC.toast(msg, 'error');
  }
  function doCheckin(id) {
    id = String(id || '').trim();
    if (!id) { fail('请输入座位编号后再签到。'); return; }
    var seat = YC.getSeat(id);
    if (!seat) { fail('座位编号「' + id + '」不存在，请核对后重试（示例：J1A-R1-01）。'); return; }
    if (seat.status !== '空闲' && seat.status !== '已预约') {
      fail('座位 ' + id + ' 当前为「' + seat.status + '」，仅空闲或已预约座位可签到。');
      return;
    }
    YC.checkin(id);
    trail('签到成功：' + id + ' 转为使用中', 'success');
    YC.toast('签到成功，座位 ' + id + ' 已转为使用中', 'success');
    render();
    scrollTo(sec('P03-01'));
  }
  function doLeave() {
    var rec = readRec();
    if (!rec || rec.state !== 'using') return;
    var m = leaveLimit();
    YC.temporaryLeave(m);
    var r2 = readRec();
    if (r2) { r2.leaveMinutes = m; YC.write(K.CHECKIN, r2); }
    trail('发起临时离座：保留 ' + m + ' 分钟，座位转为临时保留', 'warn');
    YC.toast('已发起临时离座，保留 ' + m + ' 分钟', 'success');
    render();
    scrollTo(sec('P03-03'));
  }
  function doReturn() {
    var rec = readRec();
    if (!rec || rec.state !== 'away') return;
    YC.returnConfirm();
    trail('返回确认：座位恢复使用中', 'success');
    YC.toast('返回确认成功，座位恢复使用中', 'success');
    render();
    scrollTo(sec('P03-03'));
  }
  function openEndModal() {
    var rec = readRec();
    if (!rec) return;
    var minutes = Math.floor((Date.now() - rec.startAt) / 60000);
    YC.modal('结束使用确认',
      '<p>座位 <strong>' + esc(rec.seat_id) + '</strong> 本次已使用 <strong>' + minutes + '</strong> 分钟。</p>' +
      '<p>结束后座位立即释放为<strong>空闲</strong>，系统记录使用时长并记履约：信用积分 +1。</p>',
      function () {
        var res = YC.endUse();
        if (!res) return false;
        sessionWrite(S_RECEIPT, { kind: 'end', seat: rec.seat_id, minutes: res.minutes, delta: 1, at: Date.now() });
        trail('结束使用：座位释放为空闲，信用积分 +1', 'success');
        YC.toast('已结束使用，座位释放为空闲，信用积分 +1', 'success');
        render();
        scrollTo(sec('P03-04'));
      });
  }

  /* ---------- 事件委托（只绑定一次，重渲染不重复挂监听） ---------- */
  function init() {
    var main = document.querySelector('main');
    main.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t) return;
      var act = t.getAttribute('data-act');
      if (act === 'scan') {
        var sel = document.getElementById('p03-seat-select');
        doCheckin(sel ? sel.value : '');
      } else if (act === 'goto-checkin') {
        scrollTo(sec('P03-02'));
      } else if (act === 'leave') {
        doLeave();
      } else if (act === 'return') {
        doReturn();
      } else if (act === 'end') {
        openEndModal();
      } else if (act === 'receipt-dismiss') {
        sessionRemove(S_RECEIPT);
        render();
      }
    });
    main.addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'p03-manual-form') {
        e.preventDefault();
        var input = document.getElementById('p03-seat-input');
        doCheckin(input ? input.value : '');
      }
    });
    main.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'p03-seat-select') {
        var art = document.getElementById('p03-qr-art');
        var lab = document.getElementById('p03-qr-seat');
        if (art) art.innerHTML = qrSVG(e.target.value || 'YC');
        if (lab) lab.textContent = e.target.value;
      }
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);