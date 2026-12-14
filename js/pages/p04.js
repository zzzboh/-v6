/* ============================================================
   p04.js — 消息与服务 P04 / P04-01 / P04-02 共用私有脚本
   负责人：孙俊雯。二级页按 CONVENTIONS 共用本文件。
   · P04    未读提醒条（未读公告 + 我的工单进度更新）+ 入口卡实时 meta
   · P04-01 公告列表（倒序/类别/未读点/详情已读）+ 意见反馈（报修同步志愿者任务）
            + 使用指南手风琴 + 我的工单记录（时间轴 chip）
   · P04-02 协助申请（写入 yc-tasks + 镜像工单）+ 我的申请时间轴
            + 物品登记与认领（读取志愿者 verify.storage / pickup / result）
   任务状态链：待接单 → 处理中 → 已核实 → 已完成（分支：无需处理 / 已撤销）
   自有存储键：yc-my-requests（我的申请编号 fallback）
   ============================================================ */

(function () {
  'use strict';
  var YC = window.YC;
  if (!YC) return;

  var PAGE = YC.PAGE;
  var K_MY = 'yc-my-requests';
  var FLOW = ['待接单', '处理中', '已核实', '已完成'];
  var DEMO_STUDENT = '云窗同学';

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n, w) { var s = String(n); while (s.length < (w || 2)) s = '0' + s; return s; }
  function nowStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function dayStr() {
    var d = new Date();
    return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  }
  function reduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function scrollToEl(el) {
    if (!el) return;
    /* 隐藏文档不驱动平滑滚动动画，回退为即时定位，保证深链落点正确 */
    var instant = reduced() || document.visibilityState === 'hidden';
    el.scrollIntoView({ behavior: instant ? 'instant' : 'smooth', block: 'start' });
  }
  /* 展示层术语归一：权威数据中的旧口径在界面上统一为规范术语 */
  function tidy(s) {
    return String(s == null ? '' : s).replace(/短暂离开/g, '中途离开').replace(/签退/g, '结束使用');
  }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function me() {
    var u = YC.getUser();
    return (u && u.loggedIn && u.name) ? u.name : DEMO_STUDENT;
  }
  function isAdmin() { return YC.param('role') === 'admin'; }
  function myIds() { return YC.read(K_MY, []); }
  function remember(id) {
    var l = myIds();
    if (l.indexOf(id) < 0) { l.unshift(id); YC.write(K_MY, l); }
  }
  function tasks() { return YC.getTasks(); }
  function saveTasks(list) { YC.write(YC.STORE_KEYS.TASKS, list); }
  function taskById(id) {
    return tasks().filter(function (t) { return t.id === id; })[0] || null;
  }
  function updateTask(id, patch) {
    var list = tasks();
    var t = list.filter(function (x) { return x.id === id; })[0];
    if (t) { Object.assign(t, patch); saveTasks(list); }
    return t;
  }
  function isMineTask(t) { return t.applicant === me() || myIds().indexOf(t.id) >= 0; }
  function myTasks() { return tasks().filter(isMineTask); }
  function myTickets() {
    return YC.getTickets().filter(function (t) {
      return t.applicant === me() || (t.taskId && myIds().indexOf(t.taskId) >= 0);
    });
  }
  function ticketUpdates() {
    return myTickets().filter(function (t) {
      var k = t.taskId ? taskById(t.taskId) : null;
      return !!(k && k.status !== t.taskStatus);
    });
  }
  function syncTicket(taskId) {
    var k = taskById(taskId);
    if (!k) return;
    var list = YC.getTickets(), hit = false;
    list.forEach(function (t) { if (t.taskId === taskId && t.taskStatus !== k.status) { t.taskStatus = k.status; hit = true; } });
    if (hit) YC.write(YC.STORE_KEYS.TICKETS, list);
  }
  function ackAll() {
    var list = YC.getTickets(), hit = false;
    list.forEach(function (t) {
      if (!t.taskId) return;
      if (t.applicant !== me() && myIds().indexOf(t.taskId) < 0) return;
      var k = taskById(t.taskId);
      if (k && t.taskStatus !== k.status) { t.taskStatus = k.status; hit = true; }
    });
    if (hit) YC.write(YC.STORE_KEYS.TICKETS, list);
    return hit;
  }
  function nextSeq(prefix) {
    var ds = dayStr(), max = 0;
    var re = new RegExp('^' + prefix + '-' + ds + '-(\\d+)$');
    function scan(id) {
      var m = re.exec(id || '');
      if (m) max = Math.max(max, parseInt(m[1], 10));
    }
    tasks().forEach(function (t) { scan(t.id); });
    YC.getTickets().forEach(function (t) { scan(t.id); });
    return prefix + '-' + ds + '-' + pad(max + 1, 3);
  }
  function termStatus(t) {
    if (t.cancelled) return '已撤销';
    if (t.status === '已完成' && t.verify && t.verify.conclusion === '无需处理') return '无需处理';
    return FLOW.indexOf(t.status) >= 0 ? t.status : '待接单';
  }
  function chip(s) { return '<span class="p04-chip p04-chip--' + s + '">' + s + '</span>'; }
  function flowHTML(t) {
    var term = termStatus(t);
    var idx = FLOW.indexOf(t.status);
    var closed = t.status === '已完成';
    return '<ol class="p04-flow">' + FLOW.map(function (s, i) {
      var label = (i === 3 && term !== '已完成') ? term : s;
      var cls = '';
      if (closed) cls = (i === 3 && term === '已撤销') ? 'is-end' : 'is-done';
      else if (i < idx) cls = 'is-done';
      else if (i === idx) cls = 'is-now';
      return '<li class="' + cls + '">' + label + '</li>';
    }).join('') + '</ol>';
  }
  function seatHint(input, hintEl, emptyText) {
    var v = input.value.trim();
    if (!v) { hintEl.className = 'yc-hint'; hintEl.textContent = emptyText; return null; }
    var s = YC.getSeat(v);
    if (s) {
      hintEl.className = 'yc-hint p04-seat-ok';
      hintEl.innerHTML = '座位存在：' + esc(s.space_name + ' · ' + s.parent_name) + '　' + YC.tag(s.status);
    } else {
      hintEl.className = 'yc-hint p04-seat-bad';
      hintEl.textContent = '未在座位表中找到该编号，请核对格式（如 J1A-R1-01）或留空。';
    }
    return s;
  }
  function photosOf(form) {
    return Math.max(0, Math.min(9, parseInt(form.querySelector('[name=photos]').value, 10) || 0));
  }
  /* 新增：取出压缩后的图片 dataURL 数组（配合 p04-photos.js） */
  function photoListOf(form) {
    return (window.P04Photos && form) ? window.P04Photos.list(form) : [];
  }
  function resetPhotos(form) {
    if (window.P04Photos && form) window.P04Photos.reset(form);
  }
  function showErr(el, msg) { el.textContent = msg; el.hidden = false; }

  /* ---------- 身份 / 管理者提示条 ---------- */
  function renderGate() {
    var el = document.getElementById('p04-gate');
    if (!el) return;
    if (isAdmin()) {
      el.innerHTML = '<div class="p04-banner p04-banner--admin">管理者视图：本页汇总全量工单与协助申请，异常占座核实结论可在此复核改判。' +
        '<a href="' + YC.pageHref('p07-01.html') + '">志愿者工作台 →</a></div>';
      return;
    }
    var u = YC.getUser();
    if (u && u.loggedIn) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="p04-banner">未登录，本次提交将以访客身份记录，且只保存在本机浏览器。' +
      '<a href="' + YC.pageHref('p05-01.html') + '">登录 / 注册 →</a></div>';
  }

  /* ============================================================
     P04 消息与服务
     ============================================================ */
  function renderHome() {
    var unread = YC.unreadCount(), upd = ticketUpdates().length;
    var bar = document.getElementById('p04-unread-bar');
    if (bar) {
      var text = (unread + upd) > 0
        ? '您有 <strong>' + unread + '</strong> 条未读系统通知和 <strong class="p04-unread-upd">' + upd + '</strong> 条工单进度更新，请及时查看。'
        : '暂无未读消息：系统公告与工单进度均已同步，可放心自习。';
      bar.innerHTML = '<div class="p04-unread-inner">' +
        '<span class="p04-unread-icon" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.7 21a2 2 0 0 1-3.4 0"></path></svg></span>' +
        '<span class="p04-unread-text">' + text + '</span>' +
        '<a class="yc-btn yc-btn--primary yc-btn--sm p04-unread-go" href="' + YC.pageHref('p04-01.html') + '">去查看 →</a></div>';
    }
    var m1 = document.getElementById('p04-meta-msg');
    if (m1) {
      m1.innerHTML = (unread + upd) > 0
        ? '未读公告 <strong>' + unread + '</strong> · 工单更新 <strong>' + upd + '</strong>'
        : '<span class="is-ok">消息均已同步 · 公告 / 反馈 / 指南</span>';
    }
    var m2 = document.getElementById('p04-meta-lost');
    if (m2) {
      var mine = myTasks();
      var open = mine.filter(function (t) { return t.status !== '已完成'; }).length;
      var stored = mine.filter(function (t) { return t.verify && t.verify.storage; }).length;
      m2.innerHTML = mine.length
        ? '我的申请 <strong>' + mine.length + '</strong> 件 · 未闭环 <strong>' + open + '</strong>' + (stored ? ' · 暂存待认领 ' + stored : '')
        : '<span class="is-ok">暂无申请 · 提交后实时追踪进度</span>';
    }
  }

  /* ============================================================
     P04-01 消息中心
     ============================================================ */
  var openNotices = {};
  var openTickets = {};

  function noticeList() {
    return ((window.YC_DATA && window.YC_DATA.notices) || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  }
  function renderNotices() {
    var box = document.getElementById('p04-notice-list');
    if (!box) return;
    var read = YC.read(YC.STORE_KEYS.READ, []);
    var list = noticeList();
    var unread = list.filter(function (n) { return read.indexOf(n.id) < 0; }).length;
    setText('p04-notice-count', '共 ' + list.length + ' 条 · 未读 ' + unread);
    if (!list.length) { box.innerHTML = '<div class="yc-empty">暂无系统公告。</div>'; return; }
    box.innerHTML = list.map(function (n) {
      var isRead = read.indexOf(n.id) >= 0;
      var open = !!openNotices[n.id];
      return '<div class="p04-notice' + (open ? ' is-open' : '') + (isRead ? ' is-read' : '') + '" data-id="' + esc(n.id) + '">' +
        '<button class="p04-notice-head" type="button" aria-expanded="' + open + '">' +
        '<span class="p04-notice-date">' + esc(n.date) + '</span>' +
        '<span class="p04-cat p04-cat--' + esc(n.category) + '">' + esc(n.category) + '</span>' +
        '<span class="p04-notice-title">' + esc(n.title) + '</span>' +
        '<span class="p04-dot' + (isRead ? ' is-read' : '') + '" title="' + (isRead ? '已读' : '未读') + '"></span>' +
        '<span class="p04-notice-chevron" aria-hidden="true">▾</span>' +
        '</button>' +
        (open ? '<div class="p04-notice-body"><div class="p04-notice-detail"><p>' + esc(tidy(n.detail)) + '</p>' +
          '<p class="p04-notice-meta yc-mb-0">编号 ' + esc(n.id) + ' · 发布 ' + esc(n.date) + ' · ' + esc(n.category) + '</p></div></div>' : '') +
        '</div>';
    }).join('');
  }
  function bindNotices() {
    var box = document.getElementById('p04-notice-list');
    if (box) box.addEventListener('click', function (e) {
      var head = e.target.closest('.p04-notice-head');
      if (!head) return;
      var id = head.parentNode.dataset.id;
      if (openNotices[id]) { delete openNotices[id]; }
      else { openNotices[id] = true; YC.markNoticeRead(id); }
      renderNotices();
    });
    var all = document.getElementById('p04-readall');
    if (all) all.addEventListener('click', function () {
      noticeList().forEach(function (n) { YC.markNoticeRead(n.id); });
      YC.toast('全部公告已标记已读', 'success');
      renderNotices();
    });
  }

  var FB_HINT = {
    '设施报修': '设施报修提交后将同步生成志愿者任务，由志愿者接单核实并跟进维修。',
    '通用建议': '通用建议由平台运营汇总处理、定期回复；位置与座位编号可留空。',
    '问题反馈': '问题反馈用于网络中断、环境秩序等问题；附位置与座位编号便于定位核实。'
  };
  function bindFeedback() {
    var form = document.getElementById('p04-feedback-form');
    if (!form) return;
    var type = form.querySelector('[name=type]');
    var seat = form.querySelector('[name=seat]');
    var seatHintEl = document.getElementById('p04-fb-seat-hint');
    var err = document.getElementById('p04-fb-err');
    var ok = document.getElementById('p04-fb-ok');
    type.addEventListener('change', function () {
      setText('p04-fb-type-hint', FB_HINT[type.value] || FB_HINT['设施报修']);
    });
    seat.addEventListener('input', function () {
      seatHint(seat, seatHintEl, '填写座位编号可帮助志愿者快速定位；留空则按位置描述处理。');
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      err.hidden = true;
      var desc = form.querySelector('[name=desc]').value.trim();
      if (!desc) { showErr(err, '请填写描述：写清故障现象、建议内容或问题经过。'); return; }
      var seatId = seat.value.trim();
      var seatRec = seatId ? YC.getSeat(seatId) : null;
      if (seatId && !seatRec) { showErr(err, '座位编号不存在，请核对（如 J1A-R1-01）或留空。'); return; }
      var location = form.querySelector('[name=location]').value.trim();
      var space = seatRec ? seatRec.space_name : (location || '未填写');
      var id = nextSeq('BR');
      var repair = type.value === '设施报修';
      var createdAt = nowStr();
      YC.addTicket({
        id: id, type: type.value, seat_id: seatId, space: space,
        location: location || space, description: desc,
        photos: photosOf(form), photoList: photoListOf(form), contact: form.querySelector('[name=contact]').value.trim(),
        applicant: me(), createdAt: createdAt,
        taskId: repair ? id : '', taskStatus: repair ? '待接单' : ''
      });
      if (repair) {
        var list = tasks();
        list.unshift({
          id: id, type: '设施报修', seat_id: seatId, space: space,
          location: location || space, description: desc,
          status: '待接单', applicant: me(), createdAt: createdAt
        });
        saveTasks(list);
        remember(id);
      }
      setText('p04-fb-ok-id', id);
      ok.hidden = false;
      YC.toast('工单已提交：' + id, 'success');
      form.querySelector('[name=desc]').value = '';
      resetPhotos(form);
      renderTickets();
    });
    var go = document.getElementById('p04-fb-ok-go');
    if (go) go.addEventListener('click', function () {
      scrollToEl(document.querySelector('[data-block="P04-01-04"]'));
    });
  }

  function bindGuide() {
    var box = document.getElementById('p04-guide');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var head = e.target.closest('.p04-acc-head');
      if (!head) return;
      var item = head.parentNode;
      var body = document.getElementById(head.getAttribute('aria-controls'));
      var open = head.getAttribute('aria-expanded') === 'true';
      head.setAttribute('aria-expanded', String(!open));
      item.classList.toggle('is-open', !open);
      if (body) body.hidden = open;
    });
    var first = box.querySelector('.p04-acc-item');
    if (first) first.classList.add('is-open');
  }

  function renderTickets() {
    var box = document.getElementById('p04-ticket-list');
    if (!box) return;
    var list = (isAdmin() ? YC.getTickets() : myTickets()).slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : (a.createdAt > b.createdAt ? -1 : 0); });
    var upd = ticketUpdates().length;
    setText('p04-ticket-count', '共 ' + list.length + ' 条 · 进度更新 ' + upd);
    var ackBtn = document.getElementById('p04-ack');
    if (ackBtn) ackBtn.hidden = !list.length || upd === 0;
    if (!list.length) {
      box.innerHTML = '<div class="yc-empty">暂无工单记录。<br><span class="yc-small">提交意见反馈或遗留物品协助申请后，可在此追踪处理进度。</span></div>';
      return;
    }
    box.innerHTML = list.map(function (t) {
      var k = t.taskId ? taskById(t.taskId) : null;
      var hasUpd = !!(k && k.status !== t.taskStatus);
      var open = !!openTickets[t.id];
      var statusChip = k ? chip(termStatus(k)) : chip('已提交');
      var h = '<div class="p04-ticket' + (hasUpd ? ' has-update' : '') + '" data-id="' + esc(t.id) + '">' +
        '<button class="p04-ticket-head" type="button" aria-expanded="' + open + '">' +
        '<span class="p04-ticket-id">' + esc(t.id) + '</span>' +
        '<span class="p04-type">' + esc(t.type) + '</span>' +
        '<span class="p04-ticket-place">' + esc(t.space + (t.location && t.location !== t.space ? ' · ' + t.location : '') + (t.seat_id ? ' · ' + t.seat_id : '')) + '</span>' +
        '<span>' + statusChip + (hasUpd ? ' ' + chip('有更新') : '') + '</span>' +
        '<span class="p04-notice-chevron" aria-hidden="true">▾</span>' +
        '</button>';
      if (open) {
        h += '<div class="p04-ticket-body">';
        h += k ? flowHTML(k) : '<p class="yc-hint yc-mb-0">通用反馈由平台运营汇总处理，暂无志愿者流转节点。</p>';
        h += '<dl class="p04-kv">' +
          '<div><dt>提交时间</dt><dd>' + esc(t.createdAt) + '</dd></div>' +
          '<div><dt>申请人</dt><dd>' + esc(t.applicant) + '</dd></div>' +
          '<div><dt>位置</dt><dd>' + esc(t.space + (t.location && t.location !== t.space ? ' · ' + t.location : '')) + '</dd></div>' +
          '<div><dt>座位编号</dt><dd>' + esc(t.seat_id || '—') + '</dd></div>' +
          '<div><dt>照片</dt><dd>' + (t.photos || 0) + ' 张</dd></div>' +
          '<div><dt>联系方式</dt><dd>' + esc(t.contact || '—') + '</dd></div>' +
          (k ? '<div><dt>负责志愿者</dt><dd>' + esc(k.volunteer || '待接单') + '</dd></div>' : '') +
          '</dl>';
        if (t.photoList && t.photoList.length && window.P04Photos) {
          h += window.P04Photos.thumbs(t.photoList, '现场照片');
        }
        h += '<div class="p04-ticket-desc">' + esc(t.description) + '</div>';
        if (k && k.supplements && k.supplements.length) {
          h += '<div class="p04-supp">' + k.supplements.map(function (s) { return '<span>' + esc(s.at + ' ' + s.text) + '</span>'; }).join('') + '</div>';
        }
        if (k && k.result) {
          h += '<div class="p04-result' + (k.cancelled ? ' p04-result--warn' : '') + '"><h4>处理结果 · ' + esc(k.closedAt || '') + '</h4><p>' + esc(k.result) + '</p>' +
            (k.pickup ? '<p>认领方式：' + esc(k.pickup) + '</p>' : '') + '</div>';
        }
        h += '</div>';
      }
      return h + '</div>';
    }).join('');
  }
  function bindTickets() {
    var box = document.getElementById('p04-ticket-list');
    if (box) box.addEventListener('click', function (e) {
      var head = e.target.closest('.p04-ticket-head');
      if (!head) return;
      var id = head.parentNode.dataset.id;
      if (openTickets[id]) { delete openTickets[id]; }
      else {
        openTickets[id] = true;
        var t = YC.getTickets().filter(function (x) { return x.id === id; })[0];
        if (t && t.taskId) syncTicket(t.taskId);
      }
      renderTickets();
    });
    var ack = document.getElementById('p04-ack');
    if (ack) ack.addEventListener('click', function () {
      var hit = ackAll();
      YC.toast(hit ? '工单进度已同步并标记已读' : '当前没有新的进度更新', hit ? 'success' : 'warning');
      renderTickets();
    });
  }

  function handleTabs01() {
    var tab = YC.param('tab');
    var id = YC.param('id');
    if (id) {
      var n = noticeList().filter(function (x) { return x.id === id; })[0];
      if (n) {
        openNotices[id] = true;
        YC.markNoticeRead(id);
        renderNotices();
        setTimeout(function () {
          var row = document.querySelector('.p04-notice[data-id="' + id + '"]');
          scrollToEl(row || document.querySelector('[data-block="P04-01-01"]'));
        }, 60);
        return;
      }
    }
    if (tab === 'feedback') {
      setTimeout(function () {
        scrollToEl(document.querySelector('[data-block="P04-01-02"]'));
        var sel = document.getElementById('p04-fb-type');
        if (sel) setTimeout(function () { sel.focus({ preventScroll: true }); }, reduced() ? 0 : 380);
      }, 60);
    } else if (tab === 'tickets') {
      ackAll();
      renderTickets();
      setTimeout(function () { scrollToEl(document.querySelector('[data-block="P04-01-04"]')); }, 60);
    } else if (tab === 'guide') {
      setTimeout(function () { scrollToEl(document.querySelector('[data-block="P04-01-03"]')); }, 60);
    }
  }

  /* ============================================================
     P04-02 遗留物品服务
     ============================================================ */
  function fillSpaces() {
    var sel = document.getElementById('p04-ls-space');
    if (!sel) return;
    sel.innerHTML = '<option value="">请选择建筑</option>' + YC.getSpaces().map(function (s) {
      return '<option value="' + esc(s.code) + '">' + esc(s.name) + '</option>';
    }).join('');
    var pre = YC.param('space');
    if (pre && YC.getSpace(pre)) sel.value = pre;
    var seat = document.getElementById('p04-ls-seat');
    var preSeat = YC.param('seat');
    if (seat && preSeat) {
      seat.value = preSeat;
      seatHint(seat, document.getElementById('p04-ls-seat-hint'), '填写后即时校验座位是否存在；留空则按楼层区域定位。');
    }
  }
  function bindLostForm() {
    var form = document.getElementById('p04-lost-form');
    if (!form) return;
    var seat = form.querySelector('[name=seat]');
    var seatHintEl = document.getElementById('p04-ls-seat-hint');
    var err = document.getElementById('p04-ls-err');
    var ok = document.getElementById('p04-ls-ok');
    seat.addEventListener('input', function () {
      seatHint(seat, seatHintEl, '填写后即时校验座位是否存在；留空则按楼层区域定位。');
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      err.hidden = true;
      var code = form.querySelector('[name=space]').value;
      if (!code) { showErr(err, '请选择所在建筑。'); return; }
      var area = form.querySelector('[name=area]').value.trim();
      if (!area) { showErr(err, '请填写楼层 / 区域，例如：三层 · 301自习区。'); return; }
      var desc = form.querySelector('[name=desc]').value.trim();
      if (!desc) { showErr(err, '请填写现场情况：物品特征与占用情形。'); return; }
      var seatId = seat.value.trim();
      if (seatId && !YC.getSeat(seatId)) { showErr(err, '座位编号不存在，请核对（如 J1A-R1-01）或留空。'); return; }
      var sp = YC.getSpace(code);
      var id = nextSeq('YW');
      var createdAt = nowStr();
      var kind = form.querySelector('[name=kind]').value;
      var photos = photosOf(form);
      var contact = form.querySelector('[name=contact]').value.trim();
      var list = tasks();
      list.unshift({
        id: id, type: '遗留物品协助', seat_id: seatId, space: sp.name,
        location: area, description: desc, status: '待接单',
        applicant: me(), createdAt: createdAt,
        kind: kind, photos: photos, photoList: photoListOf(form), contact: contact
      });
      saveTasks(list);
      remember(id);
      YC.addTicket({
        id: id, type: '遗留物品协助', seat_id: seatId, space: sp.name,
        location: area, description: desc, photos: photos, photoList: photoListOf(form), contact: contact,
        applicant: me(), createdAt: createdAt, taskId: id, taskStatus: '待接单'
      });
      setText('p04-ls-ok-id', id);
      ok.hidden = false;
      YC.toast('协助申请已提交：' + id, 'success');
      form.querySelector('[name=desc]').value = '';
      resetPhotos(form);
      renderReqs(); renderClaim();
    });
    var go = document.getElementById('p04-ls-ok-go');
    if (go) go.addEventListener('click', function () {
      scrollToEl(document.querySelector('[data-block="P04-02-03"]'));
    });
  }

  function renderReqs() {
    var box = document.getElementById('p04-req-list');
    if (!box) return;
    var list = (isAdmin() ? tasks() : myTasks()).slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : (a.createdAt > b.createdAt ? -1 : 0); });
    var open = list.filter(function (t) { return t.status !== '已完成'; }).length;
    setText('p04-req-count', '共 ' + list.length + ' 件 · 未闭环 ' + open);
    if (!list.length) {
      box.innerHTML = '<div class="yc-empty">暂无协助申请。<br><span class="yc-small">发现遗留物品请在上方表单提交，志愿者接单后此处展示进度与结果。</span></div>';
      return;
    }
    box.innerHTML = list.map(function (t) {
      var term = termStatus(t);
      var closed = t.status === '已完成';
      var h = '<div class="p04-req" data-id="' + esc(t.id) + '">' +
        '<div class="p04-req-head"><span class="p04-req-id">' + esc(t.id) + '</span>' +
        '<span class="p04-type">' + esc(t.type) + '</span>' + chip(term) + '</div>' +
        '<div class="p04-req-meta">' +
        '<span>提交 <strong>' + esc(t.createdAt) + '</strong></span>' +
        '<span>位置 <strong>' + esc(t.space + ' · ' + t.location) + '</strong></span>' +
        '<span>座位 <strong>' + esc(t.seat_id || '—') + '</strong></span>' +
        (t.kind ? '<span>物品 <strong>' + esc(t.kind) + '</strong></span>' : '') +
        '<span>志愿者 <strong>' + esc(t.volunteer || (t.status === '待接单' ? '预计 30 分钟内接单' : '—')) + '</strong></span>' +
        '</div>' +
        flowHTML(t) +
        '<p class="p04-req-desc">' + esc(t.description) + '</p>';
      if (t.photoList && t.photoList.length && window.P04Photos) {
        h += window.P04Photos.thumbs(t.photoList, '现场照片');
      }
      if (t.supplements && t.supplements.length) {
        h += '<div class="p04-supp">' + t.supplements.map(function (s) { return '<span>' + esc(s.at + ' ' + s.text) + '</span>'; }).join('') + '</div>';
      }
      if (t.review) {
        h += '<div class="p04-result"><h4>管理者复核 · ' + esc(t.review.at) + '</h4><p>' + esc(t.review.note) + '</p></div>';
      }
      if (closed && t.result) {
        h += '<div class="p04-result' + (t.cancelled ? ' p04-result--warn' : '') + '"><h4>处理结果 · ' + esc(t.closedAt || '') + '</h4><p>' + esc(t.result) + '</p>' +
          (t.pickup ? '<p>认领方式：' + esc(t.pickup) + '</p>' : '') + '</div>';
      }
      h += '<div class="p04-req-actions">';
      if (isMineTask(t) && !closed) {
        if (t.status === '待接单') h += '<button class="yc-btn yc-btn--sm" type="button" data-act="cancel">撤销申请</button>';
        h += '<button class="yc-btn yc-btn--sm" type="button" data-act="supp">补充说明</button>';
      }
      if (isAdmin() && t.status === '已核实' && t.verify && t.verify.conclusion === '异常占座' && !t.review) {
        h += '<button class="yc-btn yc-btn--sm yc-btn--primary" type="button" data-act="review">复核并改判空闲</button>';
      }
      if (closed) h += '<span class="yc-hint">已闭环，记录归档可追溯。</span>';
      h += '</div></div>';
      return h;
    }).join('');
  }
  function bindReqs() {
    var box = document.getElementById('p04-req-list');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var id = b.closest('.p04-req').dataset.id;
      var t = taskById(id);
      if (!t) return;
      var act = b.dataset.act;
      if (act === 'cancel') {
        YC.modal('撤销申请 ' + id,
          '<div class="yc-form"><p class="yc-small yc-muted">撤销后申请关闭、不再派单；如物品仍需协助，可重新提交申请。</p>' +
          '<p class="yc-hint">仅待接单阶段可撤销；志愿者接单后请联系志愿者或工作台协商。</p></div>',
          function () {
            updateTask(id, { status: '已完成', cancelled: true, closedAt: nowStr(), result: '申请人于 ' + nowStr() + ' 撤销申请，未进行现场处置。' });
            syncTicket(id);
            YC.toast('申请已撤销：' + id, 'success');
            renderReqs(); renderClaim();
          });
      }
      if (act === 'supp') {
        YC.modal('补充说明 · ' + id,
          '<div class="yc-form"><div class="yc-field"><label>补充内容</label>' +
          '<textarea data-supp placeholder="例如：物品增加了一把雨伞；失主预计 18:00 到值班室认领。"></textarea></div>' +
          '<p class="yc-error-text" data-err hidden></p></div>',
          function (mask) {
            var v = mask.querySelector('[data-supp]').value.trim();
            if (!v) { var el = mask.querySelector('[data-err]'); el.textContent = '请填写补充内容。'; el.hidden = false; return false; }
            var cur = taskById(id);
            var sup = (cur.supplements || []).concat([{ at: nowStr(), text: v }]);
            updateTask(id, { supplements: sup });
            YC.toast('补充说明已记录', 'success');
            renderReqs();
          });
      }
      if (act === 'review') {
        YC.modal('管理者复核 · ' + id,
          '<div class="yc-form"><p class="yc-small yc-muted">志愿者核实结论：异常占座。复核通过后座位改判为空闲，恢复预约；任务仍由志愿者闭环反馈。</p>' +
          '<p class="yc-hint">座位：' + esc(t.seat_id || '—') + ' · ' + esc(t.space + ' · ' + t.location) + '</p></div>',
          function () {
            if (t.seat_id) YC.setSeatStatus(t.seat_id, '空闲');
            updateTask(id, { review: { at: nowStr(), note: '管理者复核通过，异常占座改判，座位恢复空闲。' } });
            YC.toast('复核完成，座位已改判空闲', 'success');
            renderReqs();
          });
      }
    });
  }

  function renderClaim() {
    var box = document.getElementById('p04-claim');
    if (!box) return;
    var list = (isAdmin() ? tasks() : myTasks()).filter(function (t) { return t.verify && t.verify.storage; })
      .sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
    if (!list.length) {
      box.innerHTML = '<div class="yc-empty">暂无登记暂存记录。<br><span class="yc-small">志愿者现场核实并登记暂存后，此处将显示存放地点、认领方式与提示。</span></div>';
      return;
    }
    box.innerHTML = '<div class="p04-claim-list">' + list.map(function (t) {
      return '<div class="p04-claim">' +
        '<div class="p04-claim-id">' + esc(t.id) + chip(termStatus(t)) + '<span class="p04-type">' + esc(t.kind || t.type) + '</span></div>' +
        '<dl><dt>存放地点</dt><dd>' + esc(t.verify.storage) + '</dd></dl>' +
        '<dl><dt>认领方式</dt><dd>' + esc(t.pickup || '凭申请编号至值班室核验认领') + '</dd></dl>' +
        '<p class="p04-claim-note yc-mb-0">核实记录：' + esc(t.verify.note) +
        (t.result ? ' 处理结果：' + esc(t.result) : '') + ' 认领时请携带学生证或校园卡核验身份。</p>' +
        '</div>';
    }).join('') + '</div>';
  }

  /* ---------- 跨标签页同步（志愿者工作台处置后本页实时刷新） ---------- */
  function refresh() {
    if (PAGE === 'P04') renderHome();
    if (PAGE === 'P04-01') { renderNotices(); renderTickets(); }
    if (PAGE === 'P04-02') { renderReqs(); renderClaim(); }
  }
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === YC.STORE_KEYS.TASKS || e.key === YC.STORE_KEYS.TICKETS || e.key === YC.STORE_KEYS.READ || e.key === K_MY) refresh();
  });

  /* ---------- 启动 ---------- */
  renderGate();
  if (PAGE === 'P04') renderHome();
  if (PAGE === 'P04-01') {
    renderNotices(); bindNotices();
    bindFeedback(); bindGuide();
    renderTickets(); bindTickets();
    handleTabs01();
  }
  if (PAGE === 'P04-02') {
    fillSpaces(); bindLostForm();
    renderReqs(); bindReqs(); renderClaim();
    var tab2 = YC.param('tab');
    if (tab2 === 'tickets' || tab2 === 'progress') {
      setTimeout(function () { scrollToEl(document.querySelector('[data-block="P04-02-03"]')); }, 60);
    }
  }
})();