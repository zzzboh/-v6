/* ============================================================
   p07.js — 志愿者工作台 P07 / P07-01 / P07-02 共用私有脚本
   负责人：翟嘉怡。二级页按 CONVENTIONS 共用本文件。
   任务状态链：待接单 → 处理中 → 已核实 → 已完成
   （概览「待核实」= 已现场核实、待管理者复核闭环的任务）
   ============================================================ */

(function () {
  'use strict';
  var YC = window.YC;
  if (!YC) return;

  var PAGE = YC.PAGE;
  var VOLUNTEERS = ['小周', '小翟', '小吴', '小孙', '小张'];
  var TASK_FLOW = ['待接单', '处理中', '已核实', '已完成'];
  var STAGES = ['受理接单', '现场核实', '处置登记', '反馈闭环'];
  var K_PATROL = 'yc-patrols', K_HANDOVER = 'yc-handovers', K_EXIT = 'yc-volunteer-exit';

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function nowStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function taskTag(status) {
    var s = TASK_FLOW.indexOf(status) >= 0 ? status : '待接单';
    return '<span class="p07-tag p07-tag--' + s + '">' + s + '</span>';
  }
  function stars(n) {
    return '<span class="p07-stars" aria-label="志愿星级 ' + n + ' / 5">' + '★'.repeat(n) + '☆'.repeat(5 - n) + '</span>';
  }

  /* ---------- 身份 ---------- */
  var DEMO = {
    name: '小周', workId: 'ZY-2026-012',
    areas: ['第三教学楼 1–3 层', '新太阳学生中心 1–2 层'],
    shift: '14:00 – 18:00', stars: 4, baseHours: 26.5
  };
  function user() { return YC.getUser(); }
  function isVolunteer() { var u = user(); return !!(u && u.loggedIn && u.role === 'volunteer'); }
  function profile() {
    var u = user();
    if (isVolunteer()) return Object.assign({}, DEMO, { name: u.name || DEMO.name, workId: u.workId || DEMO.workId });
    return DEMO;
  }
  function me() { return profile().name; }

  /* ---------- 任务读写 ---------- */
  function tasks() { return YC.getTasks(); }
  function saveTasks(list) { YC.write(YC.STORE_KEYS.TASKS, list); }
  function task(id) { return tasks().filter(function (t) { return t.id === id; })[0] || null; }
  function updateTask(id, patch) {
    var list = tasks();
    var t = list.filter(function (x) { return x.id === id; })[0];
    if (t) { Object.assign(t, patch); saveTasks(list); }
    return t;
  }
  function counts() {
    var c = { '待接单': 0, '处理中': 0, '已核实': 0, '已完成': 0 };
    tasks().forEach(function (t) { if (c[t.status] !== undefined) c[t.status]++; });
    return c;
  }
  function myOpen() {
    return tasks().filter(function (t) { return t.volunteer === me() && t.status !== '已完成'; });
  }
  function myDone() {
    return tasks().filter(function (t) { return t.volunteer === me() && t.status === '已完成'; }).length;
  }
  function hours() { return (DEMO.baseHours + myDone() * 0.8).toFixed(1); }
  function patrols() {
    return YC.read(K_PATROL, [
      { id: 'XJ-20261212-01', at: '2026-12-12 15:20', place: '第三教学楼 · 一层大厅', taskId: 'YW-20261210-001', conclusion: '物品遗留', photos: 2, note: '书本水杯仍在座，已提醒周边同学勿自行移动' },
      { id: 'XJ-20261211-02', at: '2026-12-11 16:05', place: '新太阳学生中心 · 一层西侧', taskId: 'YW-20261210-002', conclusion: '正常', photos: 1, note: '桌列秩序正常，充电器已登记暂存' }
    ]);
  }
  function handovers() {
    return YC.read(K_HANDOVER, [
      { id: 'JJ-20261208-01', taskId: 'YW-20261208-004', from: '小周', to: '小翟', at: '2026-12-08 12:10', blocker: '失主未到场认领', next: '值班室登记暂存，待失主凭编号认领' }
    ]);
  }
  function exitRec() { return YC.read(K_EXIT, null); }

  /* ---------- 身份提示条（三页共用） ---------- */
  function renderBanner() {
    var el = document.getElementById('p07-gate');
    if (!el) return;
    var ex = exitRec(), u = user(), html = '';
    if (ex) {
      html = '<div class="p07-banner p07-banner--warn">退岗申请已于 ' + esc(ex.at) + ' 提交，待管理者审批。审批期间仍可查询档案与记录。' +
        '<a href="' + YC.pageHref('p07-02.html') + '">查看退岗状态 →</a></div>';
    } else if (isVolunteer()) {
      html = '';
    } else if (u && u.loggedIn) {
      html = '<div class="p07-banner p07-banner--warn">当前登录身份为学生，工作台以演示志愿者「' + esc(DEMO.name) + '」展示。' +
        '<a href="' + YC.pageHref('p05-01.html') + '?role=volunteer">切换志愿者身份 →</a></div>';
    } else {
      html = '<div class="p07-banner">未登录，当前为演示身份「' + esc(DEMO.name) + ' · ' + esc(DEMO.workId) + '」，操作仅保存在本机浏览器。' +
        '<a href="' + YC.pageHref('p05-01.html') + '?role=volunteer">登录并开通志愿者身份 →</a></div>';
    }
    el.innerHTML = html;
  }

  /* ============================================================
     P07 志愿者工作台
     ============================================================ */
  function renderDash() {
    var p = profile(), c = counts(), open = myOpen().length;
    var seal = document.getElementById('p07-seal');
    if (seal) seal.textContent = p.name.charAt(0);
    setText('p07-name', p.name);
    setText('p07-workid', p.workId);
    setText('p07-shift', '今日 ' + p.shift);
    var areas = document.getElementById('p07-areas');
    if (areas) areas.innerHTML = p.areas.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('');
    var st = document.getElementById('p07-idstars');
    if (st) st.innerHTML = stars(p.stars);
    setText('p07-open', open);

    setText('p07-entry-tasks', c['待接单'] + ' 待接单 · ' + c['处理中'] + ' 处理中');
    setText('p07-entry-manage', open + ' 项未闭环 · ' + patrols().length + ' 条巡检');

    var tiles = document.getElementById('p07-tiles');
    if (tiles) {
      tiles.innerHTML =
        tile('待接单', c['待接单'], '等待接单') +
        tile('处理中', c['处理中'], '现场处置') +
        tile('待核实', c['已核实'], '已核实待复核');
    }
    var pri = document.getElementById('p07-priority');
    if (pri) {
      var waiting = tasks().filter(function (t) { return t.status === '待接单'; })
        .sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; }).slice(0, 2);
      pri.innerHTML = waiting.length
        ? waiting.map(function (t) {
          return '<a href="' + YC.pageHref('p07-01.html') + '?task=' + encodeURIComponent(t.id) + '">' +
            '<span class="p07-priority-id">' + esc(t.id) + '</span>' +
            '<span class="yc-ellipsis">' + esc(t.space + ' · ' + t.description) + '</span>→</a>';
        }).join('')
        : '<p class="yc-small yc-faint yc-mb-0">今日暂无待接单请求，保持巡检即可。</p>';
    }
    function tile(kind, n, sub) {
      return '<div class="p07-tile" data-kind="' + kind + '"><div class="p07-tile-num">' + n + '</div>' +
        '<div class="p07-tile-label">' + kind + '</div><div class="p07-tile-sub">' + sub + '</div></div>';
    }
  }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  /* ============================================================
     P07-01 任务与请求
     ============================================================ */
  var sel = YC.param('task') || '';
  var filter = '全部';
  var mineOnly = false;

  function renderNotice() {
    var p = profile();
    setText('p07-shift-task', '遗留物品协助 · 设施报修受理');
    setText('p07-shift-area', p.areas.join('；'));
    setText('p07-shift-time', '今日 ' + p.shift);
  }

  function filtered() {
    return tasks().filter(function (t) {
      if (filter !== '全部' && t.status !== filter) return false;
      if (mineOnly && t.volunteer !== me()) return false;
      return true;
    }).sort(function (a, b) {
      var ia = TASK_FLOW.indexOf(a.status), ib = TASK_FLOW.indexOf(b.status);
      return ia - ib || (a.createdAt < b.createdAt ? -1 : 1);
    });
  }

  function renderFilter() {
    var box = document.getElementById('p07-chips');
    if (!box) return;
    var c = counts(), all = tasks().length;
    var items = [['全部', all]].concat(TASK_FLOW.map(function (s) { return [s, c[s]]; }));
    box.innerHTML = items.map(function (it) {
      return '<button class="p07-chip' + (filter === it[0] ? ' is-active' : '') + '" data-filter="' + it[0] + '">' +
        '<span>' + it[0] + '</span><span class="p07-chip-count">' + it[1] + '</span></button>';
    }).join('');
    var flow = document.getElementById('p07-filter-flow');
    if (flow) flow.innerHTML = flowHTML(sel ? task(sel) : null);
  }
  function flowHTML(t) {
    var idx = t ? TASK_FLOW.indexOf(t.status) : -1;
    return STAGES.map(function (s, i) {
      var cls = t && (t.status === '已完成' ? i <= 3 : i < idx) ? 'is-done' : (t && i === idx && t.status !== '已完成' ? 'is-now' : '');
      if (t && t.status === '已完成') cls = 'is-done';
      return '<li class="' + cls + '">' + s + '</li>';
    }).join('');
  }

  function renderList() {
    var box = document.getElementById('p07-task-list');
    if (!box) return;
    var list = filtered();
    setText('p07-queue-count', list.length + ' 条');
    if (!list.length) {
      box.innerHTML = '<div class="yc-empty">该筛选下暂无任务。<br><span class="yc-small">切换状态筛选，或取消「只看我负责的」。</span></div>';
      return;
    }
    box.innerHTML = list.map(function (t) {
      return '<button class="p07-task' + (t.id === sel ? ' is-selected' : '') + '" data-id="' + esc(t.id) + '">' +
        '<span class="p07-task-top"><span class="p07-task-id">' + esc(t.id) + '</span>' +
        '<span class="p07-type">' + esc(t.type) + '</span>' + taskTag(t.status) + '</span>' +
        '<span class="p07-task-place">' + esc(t.space + ' · ' + t.location + ' · ' + t.seat_id) + '</span>' +
        '<span class="p07-task-desc yc-ellipsis">' + esc(t.description) + '</span>' +
        '<span class="p07-task-foot"><span>' + esc(t.applicant) + '</span><span>' + esc(t.createdAt) + '</span>' +
        '<span class="' + (t.volunteer === me() ? 'is-mine' : '') + '">' + (t.volunteer ? esc(t.volunteer) + ' 负责' : '待接单') + '</span></span>' +
        '</button>';
    }).join('');
  }

  function renderDetail() {
    var box = document.getElementById('p07-detail');
    if (!box) return;
    var t = task(sel);
    if (!t) {
      box.innerHTML = '<div class="yc-empty">从中间列表选择一条任务，<br>查看申请详情并执行处置。</div>';
      return;
    }
    var seat = YC.getSeat(t.seat_id);
    var h = '<div class="p07-detail-head"><h2>' + esc(t.id) + '</h2><span class="p07-type">' + esc(t.type) + '</span>' + taskTag(t.status) + '</div>';
    h += '<dl class="p07-kv">' +
      kv('座位', esc(t.seat_id) + (seat ? ' ' + YC.tag(seat.status) : '')) +
      kv('位置', esc(t.space + ' · ' + t.location)) +
      kv('申请人', esc(t.applicant)) +
      kv('提交时间', esc(t.createdAt)) +
      kv('负责志愿者', t.volunteer ? esc(t.volunteer) + (t.volunteer === me() ? '（我）' : '') : '—') +
      '</dl>';
    h += '<div class="p07-section-label">现场情况</div><div class="p07-desc-box">' + esc(t.description) + '</div>';
    h += '<div class="p07-section-label">现场照片</div>';
    if (t.verify && t.verify.photos > 0) {
      h += '<div class="p07-photos">' + Array.apply(null, Array(t.verify.photos)).map(function (_, i) {
        return '<span class="p07-photo">照片 ' + (i + 1) + '</span>';
      }).join('') + '</div>';
    } else {
      h += '<p class="yc-small yc-faint">待现场拍摄登记（核实环节填写照片数量）。</p>';
    }
    if (t.verify) {
      h += '<div class="p07-panel"><h4>现场核实 · ' + esc(t.verify.at) + '</h4>' +
        '<p>结论：<strong>' + esc(t.verify.conclusion) + '</strong>　照片 ' + t.verify.photos + ' 张</p>' +
        '<p>' + esc(t.verify.note) + '</p>' +
        (t.verify.storage ? '<p>暂存地点：' + esc(t.verify.storage) + '</p>' : '') + '</div>';
    }
    if (t.status === '已完成' && t.result) {
      h += '<div class="p07-panel p07-panel--ok"><h4>处理结果 · ' + esc(t.closedAt || '') + '</h4><p>' + esc(t.result) + '</p>' +
        (t.pickup ? '<p>认领方式：' + esc(t.pickup) + '</p>' : '') + '</div>';
    }
    if (t.transferNote) {
      h += '<div class="p07-panel p07-panel--warn"><h4>转交记录</h4><p>' + esc(t.transferNote) + '</p></div>';
    }
    h += '<div class="p07-actions">' + actionsHTML(t) + '</div>';
    h += '<div class="p07-section-label">处置流程（受理 → 核实 → 处置 → 反馈）</div><ol class="p07-flow">' + flowHTML(t) + '</ol>';
    h += '<p class="yc-hint">时限要求：接单 ≤ 30 分钟，到场核实 ≤ 2 小时，处置反馈 ≤ 24 小时。不得自行移动他人财物；异常占座须管理者复核后改判座位状态。</p>';
    box.innerHTML = h;
  }
  function kv(k, v) { return '<dt>' + k + '</dt><dd>' + v + '</dd>'; }
  function actionsHTML(t) {
    var mine = t.volunteer === me();
    if (t.status === '待接单') {
      return '<button class="yc-btn yc-btn--primary" data-act="accept">接单</button>' +
        '<button class="yc-btn" data-act="transfer">转交他人</button>';
    }
    if (t.status === '处理中') {
      return (mine ? '<button class="yc-btn yc-btn--primary" data-act="verify">现场核实登记</button>' : '') +
        '<button class="yc-btn" data-act="transfer">转交他人</button>' +
        (mine ? '' : '<span class="yc-small yc-faint">由 ' + esc(t.volunteer) + ' 处理中</span>');
    }
    if (t.status === '已核实') {
      return '<button class="yc-btn yc-btn--primary" data-act="close">处置反馈与闭环</button>' +
        (t.verify && t.verify.conclusion === '异常占座'
          ? '<a class="yc-btn" href="' + YC.pageHref('p04-02.html') + '?role=admin">管理者复核入口</a>' : '');
    }
    return '<span class="yc-small yc-faint">任务已闭环，记录归档可追溯。</span>';
  }

  function bindWork() {
    var chips = document.getElementById('p07-chips');
    if (chips) chips.addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]');
      if (!b) return;
      filter = b.dataset.filter;
      renderFilter(); renderList();
    });
    var mine = document.getElementById('p07-mine');
    if (mine) mine.addEventListener('change', function () { mineOnly = mine.checked; renderList(); });
    var list = document.getElementById('p07-task-list');
    if (list) list.addEventListener('click', function (e) {
      var b = e.target.closest('.p07-task');
      if (!b) return;
      sel = b.dataset.id;
      renderList(); renderDetail(); renderFilter();
      if (window.innerWidth <= 1100) document.getElementById('p07-detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    var detail = document.getElementById('p07-detail');
    if (detail) detail.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var t = task(sel);
      if (!t) return;
      if (b.dataset.act === 'accept') doAccept(t);
      if (b.dataset.act === 'transfer') doTransfer(t);
      if (b.dataset.act === 'verify') doVerify(t);
      if (b.dataset.act === 'close') doClose(t);
    });
  }

  function refreshWork() { renderFilter(); renderList(); renderDetail(); }

  function doAccept(t) {
    updateTask(t.id, { status: '处理中', volunteer: me(), acceptedAt: nowStr() });
    YC.toast('已接单 ' + t.id + '，请在 2 小时内到场核实', 'success');
    refreshWork();
  }

  function modalErr(mask, msg) {
    var el = mask.querySelector('[data-err]');
    if (el) { el.textContent = msg; el.hidden = false; }
    return false;
  }
  function doTransfer(t) {
    var opts = VOLUNTEERS.filter(function (v) { return v !== me(); })
      .map(function (v) { return '<option>' + v + '</option>'; }).join('');
    YC.modal('转交任务 ' + t.id,
      '<div class="yc-form">' +
      '<div class="yc-field"><label>下一步处理人</label><select data-to>' + opts + '</select></div>' +
      '<div class="yc-field"><label>卡点与转交原因</label><textarea data-why placeholder="例如：该楼宇不在本人分管范围 / 当前时段冲突"></textarea></div>' +
      '<p class="yc-error-text" data-err hidden></p></div>',
      function (mask) {
        var why = mask.querySelector('[data-why]').value.trim();
        if (!why) return modalErr(mask, '请填写卡点与转交原因，便于接手人继续处理。');
        var to = mask.querySelector('[data-to]').value;
        updateTask(t.id, { volunteer: to, status: t.status === '待接单' ? '处理中' : t.status, transferNote: nowStr() + ' 由 ' + me() + ' 转交 ' + to + '：' + why });
        YC.toast('已转交给 ' + to, 'success');
        refreshWork();
      });
  }
  function doVerify(t) {
    var mask = YC.modal('现场核实登记 · ' + t.id,
      '<div class="yc-form">' +
      '<div class="yc-field"><label>核实结论</label><select data-conclusion>' +
      ['物品遗留', '异常占座', '设施故障', '无需处理'].map(function (c) { return '<option>' + c + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="yc-field"><label>现场情况记录</label><textarea data-note placeholder="物品特征 / 占用情形 / 故障表现，以及已采取的现场措施"></textarea></div>' +
      '<div class="yc-field"><label>现场照片数量</label><input type="number" data-photos min="0" max="9" value="2"></div>' +
      '<div class="yc-field" data-storage-field hidden><label>物品登记暂存地点</label><input data-storage placeholder="例如：一教值班室"></div>' +
      '<p class="yc-hint">不得自行移动他人财物；登记暂存须双人核对。异常占座结论提交管理者复核。</p>' +
      '<p class="yc-error-text" data-err hidden></p></div>',
      function (mask) {
        var conclusion = mask.querySelector('[data-conclusion]').value;
        var note = mask.querySelector('[data-note]').value.trim();
        var photos = Math.max(0, Math.min(9, parseInt(mask.querySelector('[data-photos]').value, 10) || 0));
        var storage = mask.querySelector('[data-storage]').value.trim();
        if (!note) return modalErr(mask, '请填写现场情况记录。');
        if (conclusion === '物品遗留' && !storage) return modalErr(mask, '物品遗留须填写登记暂存地点。');
        updateTask(t.id, {
          status: '已核实', verifiedAt: nowStr(),
          verify: { conclusion: conclusion, note: note, photos: photos, storage: storage, at: nowStr() }
        });
        YC.toast('核实已登记：' + conclusion, 'success');
        refreshWork();
      });
    var selEl = mask.querySelector('[data-conclusion]');
    var field = mask.querySelector('[data-storage-field]');
    selEl.addEventListener('change', function () { field.hidden = selEl.value !== '物品遗留'; });
  }
  function doClose(t) {
    var v = t.verify || {};
    var suggest = {
      '物品遗留': '物品已登记暂存至' + (v.storage || '值班室') + '，失主可凭申请编号认领',
      '异常占座': '现场核实为异常占座，已提交管理者复核，座位待改判释放',
      '设施故障': '已提交设施报修并提示暂停使用，等待维修反馈',
      '无需处理': '现场核实无需处理，向申请人反馈后关闭申请'
    }[v.conclusion] || '';
    YC.modal('处置反馈与闭环 · ' + t.id,
      '<div class="yc-form">' +
      '<div class="yc-field"><label>处理结果反馈</label><textarea data-result>' + esc(suggest) + '</textarea></div>' +
      (v.conclusion === '物品遗留'
        ? '<div class="yc-field"><label>认领方式</label><input data-pickup value="凭申请编号至值班室认领"></div>' : '') +
      '<p class="yc-hint">闭环后任务归档，计入服务时长与交接核对清单。</p>' +
      '<p class="yc-error-text" data-err hidden></p></div>',
      function (mask) {
        var result = mask.querySelector('[data-result]').value.trim();
        if (!result) return modalErr(mask, '请填写处理结果反馈。');
        var pickupEl = mask.querySelector('[data-pickup]');
        updateTask(t.id, { status: '已完成', result: result, pickup: pickupEl ? pickupEl.value.trim() : '', closedAt: nowStr() });
        YC.toast('任务已闭环：' + t.id, 'success');
        refreshWork();
      });
  }

  /* ============================================================
     P07-02 个人管理中心
     ============================================================ */
  function renderWorkInfo() {
    var p = profile();
    setText('p07-wi-id', p.workId);
    setText('p07-wi-area', p.areas.join('；'));
    setText('p07-wi-hours', hours());
    var st = document.getElementById('p07-wi-stars');
    if (st) st.innerHTML = stars(p.stars);
    setText('p07-wi-done', myDone());
    setText('p07-wi-open', myOpen().length);
  }

  function renderPatrols() {
    var box = document.getElementById('p07-patrol-list');
    if (!box) return;
    var list = patrols();
    box.innerHTML = '<div class="p07-rec-head"><span>时间</span><span>地点</span><span>任务编号</span><span>结论</span><span>照片</span></div>' +
      (list.length ? list.map(function (r) {
        return '<div class="p07-rec"><span class="p07-rec-time">' + esc(r.at) + '</span><span>' + esc(r.place) + '</span>' +
          '<span class="p07-rec-task">' + esc(r.taskId || '—') + '</span><span>' + esc(r.conclusion) + '</span><span>' + r.photos + ' 张</span></div>' +
          (r.note ? '<div class="p07-rec-note">' + esc(r.note) + '</div>' : '');
      }).join('') : '<div class="yc-empty">暂无巡检记录。</div>');
    var taskSel = document.getElementById('p07-p-task');
    if (taskSel) {
      taskSel.innerHTML = '<option value="">无关联任务</option>' + tasks().filter(function (t) { return t.status !== '已完成'; })
        .map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.id) + ' · ' + esc(t.space) + '</option>'; }).join('');
    }
  }
  function bindPatrolForm() {
    var form = document.getElementById('p07-patrol-form');
    if (!form) return;
    var at = form.querySelector('[name=at]');
    var d = new Date();
    at.value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var place = form.querySelector('[name=place]').value;
      var conclusion = form.querySelector('[name=conclusion]').value;
      var photos = Math.max(0, Math.min(9, parseInt(form.querySelector('[name=photos]').value, 10) || 0));
      var note = form.querySelector('[name=note]').value.trim();
      var taskId = form.querySelector('[name=task]').value;
      var list = patrols();
      list.unshift({
        id: 'XJ-' + Date.now(), at: at.value.replace('T', ' '), place: place,
        taskId: taskId, conclusion: conclusion, photos: photos, note: note
      });
      YC.write(K_PATROL, list);
      YC.toast('巡检记录已保存', 'success');
      if (conclusion === '设施故障') YC.toast('发现设施故障：请另经意见反馈提交报修工单', 'warning');
      form.querySelector('[name=note]').value = '';
      renderPatrols(); renderWorkInfo(); renderExit();
    });
  }

  function renderHandover() {
    var box = document.getElementById('p07-handover-open');
    if (!box) return;
    var open = myOpen();
    setText('p07-handover-count', open.length);
    box.innerHTML = open.length ? open.map(function (t) {
      var opts = VOLUNTEERS.filter(function (v) { return v !== me(); })
        .map(function (v) { return '<option>' + v + '</option>'; }).join('');
      return '<div class="p07-handover-item" data-id="' + esc(t.id) + '">' +
        '<div><div class="p07-task-top"><span class="p07-task-id">' + esc(t.id) + '</span><span class="p07-type">' + esc(t.type) + '</span>' + taskTag(t.status) + '</div>' +
        '<div class="yc-field"><label>卡点记录</label><input data-blocker placeholder="例如：失主未到场 / 等待管理者复核"></div></div>' +
        '<div class="yc-field"><label>下一步处理人</label><select data-to>' + opts + '</select></div>' +
        '<button class="yc-btn yc-btn--primary" data-act="handover">移交</button></div>';
    }).join('') : '<div class="p07-exit-state p07-exit-state--ok">当前没有未闭环任务，无需交接。</div>';

    var rec = document.getElementById('p07-handover-rec');
    if (rec) {
      var list = handovers().slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
      rec.innerHTML = list.length ? list.map(function (r) {
        var t = task(r.taskId);
        var closed = t && t.status === '已完成';
        return '<div class="p07-handover-rec"><strong>' + esc(r.id) + ' · ' + esc(r.taskId) + '</strong>' +
          '<span>' + esc(r.from) + ' → ' + esc(r.to) + '　' + esc(r.at) + '　<span class="' + (closed ? 'is-closed' : 'is-open') + '">' + (closed ? '已闭环' : '未闭环') + '</span></span>' +
          '<span>卡点：' + esc(r.blocker) + '</span><span>下一步：' + esc(r.next) + '（' + esc(r.to) + '）</span></div>';
      }).join('') : '<p class="yc-small yc-faint">暂无交接记录。</p>';
    }
  }
  function bindHandover() {
    var box = document.getElementById('p07-handover-open');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act=handover]');
      if (!b) return;
      var item = b.closest('.p07-handover-item');
      var id = item.dataset.id;
      var blocker = item.querySelector('[data-blocker]').value.trim();
      var to = item.querySelector('[data-to]').value;
      if (!blocker) { YC.toast('请填写卡点记录后再移交', 'warning'); return; }
      var list = handovers();
      list.unshift({ id: 'JJ-' + Date.now(), taskId: id, from: me(), to: to, at: nowStr(), blocker: blocker, next: blocker + '，由 ' + to + ' 继续处理' });
      YC.write(K_HANDOVER, list);
      updateTask(id, { volunteer: to, handoverNote: nowStr() + ' ' + me() + ' → ' + to + '：' + blocker });
      YC.toast('已移交 ' + id + ' 给 ' + to, 'success');
      renderHandover(); renderWorkInfo(); renderExit();
    });
  }

  function renderExit() {
    var box = document.getElementById('p07-exit');
    if (!box) return;
    var ex = exitRec(), open = myOpen().length;
    if (ex) {
      box.innerHTML = '<div class="p07-exit-state p07-exit-state--ok">退岗申请已提交（' + esc(ex.at) + '）· 待管理者审批。' +
        '服务时长 ' + esc(ex.hours) + ' 小时 · 已完成 ' + ex.completed + ' 项 · 交接 ' + ex.handovers + ' 条。' +
        '<button class="yc-btn yc-btn--sm" data-act="withdraw">撤销申请</button></div>';
    } else if (open > 0) {
      box.innerHTML = '<div class="p07-exit-state p07-exit-state--warn">尚有 <strong>' + open + '</strong> 项未闭环任务，须逐条交接后方可退岗。' +
        '<button class="yc-btn yc-btn--sm" data-act="goto-handover">去交接 →</button></div>';
    } else {
      box.innerHTML = '<div class="p07-exit-state">未闭环任务已清零，可提交退岗申请。' +
        '<button class="yc-btn yc-btn--primary" data-act="exit">提交退岗申请</button></div>';
    }
  }
  function bindExit() {
    var box = document.getElementById('p07-exit');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.dataset.act;
      if (act === 'goto-handover') {
        document.querySelector('[data-block="P07-02-03"]').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (act === 'withdraw') {
        YC.remove(K_EXIT);
        var u = user();
        if (u && u.loggedIn) { u.role = 'volunteer'; YC.write(YC.STORE_KEYS.USER, u); }
        YC.toast('退岗申请已撤销', 'success');
        renderExit(); renderBanner();
      }
      if (act === 'exit') {
        var p = profile();
        YC.modal('提交退岗申请',
          '<div class="yc-form"><p class="yc-small yc-muted">请核对服务档案：志愿者 ' + esc(p.name) + '（' + esc(p.workId) + '），' +
          '服务时长 ' + hours() + ' 小时，已完成任务 ' + myDone() + ' 项，交接记录 ' + handovers().length + ' 条，未闭环任务 0 项。</p>' +
          '<p class="yc-hint">提交后进入管理者审批，审批期间身份保留；审批通过后志愿者身份回收。</p></div>',
          function () {
            YC.write(K_EXIT, { at: nowStr(), name: p.name, workId: p.workId, hours: hours(), completed: myDone(), handovers: handovers().length });
            var u = user();
            if (u && u.loggedIn) { u.role = 'student'; YC.write(YC.STORE_KEYS.USER, u); }
            YC.toast('退岗申请已提交，待管理者审批', 'success');
            renderExit(); renderBanner(); renderWorkInfo();
          });
      }
    });
  }

  /* ---------- 启动 ---------- */
  renderBanner();
  if (PAGE === 'P07') renderDash();
  if (PAGE === 'P07-01') {
    if (!sel || !task(sel)) { var first = filtered()[0]; sel = first ? first.id : ''; }
    renderNotice(); refreshWork(); bindWork();
  }
  if (PAGE === 'P07-02') {
    renderWorkInfo(); renderPatrols(); bindPatrolForm();
    renderHandover(); bindHandover(); renderExit(); bindExit();
  }
})();