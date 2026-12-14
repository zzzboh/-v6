/* ============================================================
   p05.js — 个人中心 P05 / P05-01 / P05-02 / P05-03 共用私有脚本
   负责人：孙俊雯。二级页按 CONVENTIONS 共用本文件。
   存储：yc-user / yc-credits / yc-stars（框架键）
         yc-appeals / yc-lang（本模块自有键）
   ============================================================ */

(function () {
  'use strict';
  var YC = window.YC;
  if (!YC) return;

  var PAGE = YC.PAGE;
  var D = window.YC_DATA || {};
  var K_APPEALS = 'yc-appeals';
  var K_LANG = 'yc-lang';
  var COLORS = ['qing', 'dai', 'he', 'shan', 'jin'];
  var COLOR_NAMES = { qing: '宣纸青', dai: '远黛', he: '荷绿', shan: '远山', jin: '缃金' };
  var TIERS = [
    ['3 星', '信用良好：全部预约权限开放，可优先预约热门时段。'],
    ['2 星', '轻微违约提醒：预约权限不变，请在履约时留意时限。'],
    ['1 星', '违约累计：提交预约前需阅读并确认使用规则。'],
    ['0 星', '限制预约：同时仅可持有 1 个预约，学期末统一重置为 3 星。']
  ];

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function setText(id, v) { var el = $(id); if (el) el.textContent = v; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function nowStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmt(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || '');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function hash(s) {
    var h = 5381, i;
    for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'h' + h.toString(16);
  }
  function reduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function jump(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  }
  function flash(el) {
    if (!el) return;
    el.classList.add('is-flash');
    setTimeout(function () { el.classList.remove('is-flash'); }, 1600);
  }
  function block(code) { return document.querySelector('[data-block="' + code + '"]'); }

  /* ---------- 账号 ---------- */
  function user() { return YC.getUser(); }
  function logged() { var u = user(); return !!(u && u.loggedIn); }
  function roleName(u) {
    if (!u || !u.loggedIn) return '未登录';
    return u.role === 'volunteer' ? '志愿者' : (u.role === 'admin' ? '管理者' : '学生');
  }
  function nick(u) { return (u && (u.nickname || u.name)) || '未登录同学'; }
  function sealChar(u) {
    if (u && u.avatar && u.avatar.char) return u.avatar.char;
    return nick(u).charAt(0);
  }
  function sealColor(u) {
    var c = u && u.avatar && u.avatar.color;
    return COLORS.indexOf(c) >= 0 ? c : 'qing';
  }
  function sealHTML(u) {
    return '<span class="p05-seal p05-seal--' + sealColor(u) + '" aria-hidden="true">' + esc(sealChar(u)) + '</span>';
  }
  function roleChip(u) {
    var r = u && u.loggedIn ? u.role : 'guest';
    var cls = r === 'volunteer' ? ' p05-role--volunteer' : (r === 'admin' ? ' p05-role--admin' : (r === 'guest' ? ' p05-role--guest' : ''));
    return '<span class="p05-role' + cls + '">' + esc(roleName(u)) + '</span>';
  }
  function syncHeader() { if (YC.renderHeader) YC.renderHeader(); }
  function renderSide() {
    var el = $('p05-side-user');
    if (!el) return;
    var u = user();
    el.innerHTML = sealHTML(u) +
      '<span><span class="p05-side-uname">' + esc(nick(u)) + '</span><br>' +
      '<span class="p05-side-urole">' + esc(roleName(u)) + (logged() ? ' · ' + esc(u.studentId || '') : ' · 只读浏览') + '</span></span>';
  }

  /* ---------- 信用（首次访问写入一次演示明细） ---------- */
  function credits() {
    var c = YC.getCredits();
    if ((!c.records || !c.records.length) && !c.demoSeeded) {
      var day = 86400000, t = Date.now();
      c = {
        stars: 3, points: 0, demoSeeded: true,
        records: [
          { delta: 1, reason: '按时履约结束使用', minutes: 126, at: new Date(t - day - 2 * 3600000).toISOString() },
          { delta: -1, reason: '临时离座超时未返回，座位被释放', minutes: null, at: new Date(t - 2 * day - 5 * 3600000).toISOString() },
          { delta: 1, reason: '按时签到', minutes: null, at: new Date(t - 3 * day - 3600000).toISOString() },
          { delta: -1, reason: '预约超时未签到，系统自动释放座位', minutes: null, at: new Date(t - 5 * day - 3 * 3600000).toISOString() }
        ]
      };
      YC.write(YC.STORE_KEYS.CREDITS, c);
    }
    return c;
  }
  function starsHTML(n, max) {
    var h = '', i;
    for (i = 0; i < max; i++) h += i < n ? '★' : '<span class="is-off">★</span>';
    return '<span class="p05-stars" aria-label="信用星级 ' + n + ' / ' + max + '">' + h + '</span>';
  }
  function openCounts() {
    var bs = YC.read(YC.STORE_KEYS.BOOKINGS, []) || [];
    var ts = YC.getTickets();
    var b = bs.filter(function (x) { return x.status === 'active' || x.status === 'checked-in'; }).length;
    var t = ts.filter(function (x) { return x.status !== '已完成' && x.status !== '已归档'; }).length;
    return { bookings: b, tickets: t };
  }
  /* 规则表文案对齐术语红线（数据源为权威 json，仅在展示层替换旧称） */
  function ruleBehavior(s) {
    return String(s).replace('正常签退履约', '按时履约结束使用').replace('异常物品占座', '异常占座');
  }

  /* ---------- 申诉读写 ---------- */
  function appeals() { return YC.read(K_APPEALS, []) || []; }
  function saveAppeals(l) { YC.write(K_APPEALS, l); }
  function appealTag(s) {
    var ok = ['待审核', '申诉通过', '申诉驳回'].indexOf(s) >= 0 ? s : '待审核';
    return '<span class="p05-tag p05-tag--' + ok + '">' + ok + '</span>';
  }

  /* ============================================================
     P05 个人中心概览
     ============================================================ */
  function renderCarousel() {
    var wrap = $('p05-carousel');
    if (!wrap) return;
    var list = (D.notices || []).slice(0, 4);
    if (!list.length) { wrap.innerHTML = '<div class="yc-empty">暂无公告。</div>'; return; }
    var track = $('p05-carousel-track'), dots = $('p05-carousel-dots');
    track.innerHTML = list.map(function (n) {
      return '<a class="yc-carousel-slide p05-notice-slide" href="' + YC.pageHref('p04-01.html') + '?id=' + encodeURIComponent(n.id) + '">' +
        '<span class="p05-notice-cat">' + esc(n.category) + '</span>' +
        '<span class="p05-notice-title yc-ellipsis">' + esc(n.title) + '</span>' +
        '<span class="p05-notice-date">' + esc(n.date) + '</span></a>';
    }).join('');
    dots.innerHTML = list.map(function (n, i) {
      return '<button class="yc-carousel-dot' + (i === 0 ? ' is-active' : '') + '" data-i="' + i + '" aria-label="第' + (i + 1) + '条公告"></button>';
    }).join('');
    var idx = 0, timer = null;
    function go(i) {
      idx = (i + list.length) % list.length;
      track.style.transform = 'translateX(-' + (idx * 100) + '%)';
      var ds = dots.children, k;
      for (k = 0; k < ds.length; k++) ds[k].className = 'yc-carousel-dot' + (k === idx ? ' is-active' : '');
    }
    function start() { if (!timer && !reduced()) timer = setInterval(function () { go(idx + 1); }, 6000); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    $('p05-carousel-prev').addEventListener('click', function () { go(idx - 1); });
    $('p05-carousel-next').addEventListener('click', function () { go(idx + 1); });
    dots.addEventListener('click', function (e) {
      var b = e.target.closest('[data-i]');
      if (b) go(parseInt(b.dataset.i, 10));
    });
    wrap.addEventListener('mouseenter', stop);
    wrap.addEventListener('mouseleave', start);
    start();
  }

  function renderSummary() {
    var u = user(), c = credits(), oc = openCounts();
    var seal = $('p05-sum-seal');
    if (seal) seal.outerHTML = sealHTML(u).replace('class="p05-seal', 'id="p05-sum-seal" class="p05-seal');
    setText('p05-sum-name', nick(u));
    var role = $('p05-sum-role');
    if (role) role.innerHTML = roleChip(u);
    setText('p05-sum-sub', logged() ? '学号 ' + u.studentId + ' · 登录于 ' + (u.loginAt || '—') : '校园统一身份认证登录后展示你的账号摘要');
    var st = $('p05-sum-stars');
    if (st) st.innerHTML = starsHTML(c.stars, 3);
    setText('p05-sum-points', c.points);
    var meta = $('p05-sum-meta');
    if (meta) {
      meta.innerHTML =
        '<span class="p05-meta-chip">信用积分 <strong>' + c.points + '</strong></span>' +
        '<span class="p05-meta-chip">星标空间 <strong>' + YC.getStars().length + '</strong> 个</span>' +
        '<span class="p05-meta-chip' + (oc.bookings + oc.tickets ? ' p05-meta-chip--warn' : '') + '">未闭环预约 <strong>' + oc.bookings + '</strong> · 工单 <strong>' + oc.tickets + '</strong></span>' +
        (logged() ? '' : '<a class="yc-btn yc-btn--primary yc-btn--sm" href="' + YC.pageHref('p05-01.html') + '">登录 / 注册</a>');
    }
  }

  function renderEntries() {
    var c = credits(), oc = openCounts();
    setText('p05-entry-account-meta', logged() ? ('当前身份 ' + roleName(user()) + ' · 未闭环预约 ' + oc.bookings + ' · 工单 ' + oc.tickets) : '未登录 · 登录后查看账号与安全设置');
    var em = $('p05-entry-credit-meta');
    if (em) em.innerHTML = '信用星级 <strong>' + c.stars + '/3</strong> · 信用积分 ' + c.points + ' · 明细 ' + c.records.length + ' 条';
    setText('p05-entry-star-meta', '星标空间 ' + YC.getStars().length + ' 个 · 主题 ' + themeLabel());
  }
  function themeLabel() {
    var v = null;
    try { v = localStorage.getItem('yc-theme'); } catch (e) {}
    return v === 'dark' ? '银河自习室' : (v === 'light' ? '国画清雅' : '跟随系统');
  }

  function bindOverviewTab() {
    var tab = YC.param('tab');
    var map = { account: 0, credit: 1, stars: 2 };
    if (map[tab] === undefined) return;
    setTimeout(function () {
      var sec = block('P05-03');
      jump(sec);
      var cards = sec ? sec.querySelectorAll('.p05-entry') : [];
      flash(cards[map[tab]]);
    }, 250);
  }

  /* ============================================================
     P05-01 账号与系统
     ============================================================ */
  var pendingVol = YC.param('role') === 'volunteer';
  var profileFill = null;

  function fromHref() {
    var f = YC.param('from');
    if (!/^P0[1-7](-0[1-3])?$/.test(f)) return '';
    return YC.pageHref(f.toLowerCase() + '.html');
  }

  function renderAuth() {
    var box = $('p05-auth-body');
    if (!box) return;
    var u = user();
    if (logged()) {
      var back = fromHref();
      box.innerHTML =
        '<div class="p05-session">' + sealHTML(u) +
        '<span class="p05-session-id"><span class="p05-session-name">' + esc(nick(u)) + roleChip(u) + '</span>' +
        '<span class="p05-session-sub">学号 ' + esc(u.studentId) + ' · 登录于 ' + esc(u.loginAt || '—') +
        (u.pwdChangedAt ? ' · 密码更新于 ' + esc(u.pwdChangedAt) : '') + '</span></span>' +
        '<span class="p05-session-actions">' +
        (back ? '<a class="yc-btn yc-btn--sm" href="' + back + '">返回来源页 →</a>' : '') +
        '<a class="yc-btn yc-btn--sm" href="' + YC.pageHref('p05.html') + '">个人中心概览</a>' +
        '<button class="yc-btn yc-btn--sm" data-act="logout">退出登录</button></span></div>' +
        '<p class="yc-hint yc-mb-0">一人一号，禁止转借。退出登录仅清除本机会话，星标与信用记录保留在本浏览器。</p>';
    } else {
      box.innerHTML =
        '<div class="p05-auth-grid"><form class="yc-form" id="p05-login-form" novalidate>' +
        '<div class="yc-field"><label for="p05-login-sid">学号</label><input id="p05-login-sid" name="sid" inputmode="numeric" autocomplete="username" placeholder="如 2026010101" maxlength="12"></div>' +
        '<div class="yc-field"><label for="p05-login-name">姓名</label><input id="p05-login-name" name="name" autocomplete="name" placeholder="与校园卡一致" maxlength="12"></div>' +
        '<div class="yc-field"><label for="p05-login-pwd">统一身份认证密码</label><input id="p05-login-pwd" name="pwd" type="password" autocomplete="current-password" placeholder="不少于 6 位"></div>' +
        '<p class="yc-error-text" id="p05-login-err" hidden></p>' +
        '<div><button class="yc-btn yc-btn--primary" type="submit">登录校园统一身份认证</button></div>' +
        '<p class="yc-hint yc-mb-0">本平台采用校园统一身份认证登录，不提供手机号独立注册；志愿者与管理者身份由后台开通。密码只保存在本机浏览器。</p>' +
        (pendingVol ? '<p class="yc-hint yc-mb-0">已为你预选志愿者身份：登录后将引导至「身份切换」提交开通申请。</p>' : '') +
        '</form>' +
        '<div class="p05-lock" style="display:block">登录后可使用：<br>· 预约与签到记录同步<br>· 信用积分与申诉提交<br>· 星标空间跨页保留<br>· 志愿者身份开通申请</div></div>';
      if (profileFill) profileFill();
      $('p05-login-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var sid = $('p05-login-sid').value.trim();
        var name = $('p05-login-name').value.trim();
        var pwd = $('p05-login-pwd').value;
        var err = $('p05-login-err');
        function fail(m) { err.textContent = m; err.hidden = false; }
        if (!/^\d{6,12}$/.test(sid)) return fail('学号应为 6–12 位数字，请与校园卡核对。');
        if (name.length < 2) return fail('请填写与校园卡一致的姓名（至少 2 个字符）。');
        if (pwd.length < 6) return fail('统一身份认证密码不少于 6 位。');
        err.hidden = true;
        var u = {
          name: name, studentId: sid, role: 'student', loggedIn: true,
          nickname: name, avatar: { char: name.charAt(0), color: 'qing' },
          pwdHash: hash(pwd), loginAt: nowStr()
        };
        YC.write(YC.STORE_KEYS.USER, u);
        syncHeader(); renderSide(); renderAuth(); renderRole();
        YC.toast('登录成功，欢迎回来，' + name, 'success');
        if (pendingVol) { pendingVol = false; setTimeout(function () { jump(block('P05-01-04')); flash(block('P05-01-04')); }, 300); }
      });
    }
    if (profileFill) profileFill();
  }
  function onAuthClick(e) {
    var b = e.target.closest('[data-act=logout]');
    if (!b) return;
    YC.remove(YC.STORE_KEYS.USER);
    syncHeader(); renderSide(); renderAuth(); renderRole();
    YC.toast('已退出登录，本机会话已清除', 'success');
  }

  function bindProfile() {
    var form = $('p05-profile-form');
    if (!form) return;
    function fill() {
      var u = user(), on = logged();
      $('p05-nick').value = on ? nick(u) : '';
      $('p05-avatar-char').value = on ? sealChar(u) : '';
      var color = sealColor(u), i;
      for (i = 0; i < COLORS.length; i++) {
        var r = form.querySelector('input[value="' + COLORS[i] + '"]');
        if (r) r.checked = on && COLORS[i] === color;
      }
      var inputs = form.querySelectorAll('input, button');
      for (i = 0; i < inputs.length; i++) inputs[i].disabled = !on;
      var lock = $('p05-profile-lock');
      if (lock) lock.hidden = on;
      preview();
    }
    function preview() {
      var el = $('p05-profile-preview-seal');
      if (!el) return;
      var ch = $('p05-avatar-char').value.trim() || $('p05-nick').value.trim().charAt(0) || '云';
      var checked = form.querySelector('input[name=p05-avatar-color]:checked');
      var color = checked ? checked.value : 'qing';
      el.className = 'p05-seal p05-seal--' + color;
      el.textContent = ch.charAt(0);
      setText('p05-profile-preview-name', $('p05-nick').value.trim() || '昵称预览');
      setText('p05-profile-preview-color', COLOR_NAMES[color]);
    }
    form.addEventListener('input', preview);
    form.addEventListener('change', preview);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!logged()) { YC.requireLogin(); return; }
      var err = $('p05-profile-err');
      var nickname = $('p05-nick').value.trim();
      var ch = $('p05-avatar-char').value.trim();
      if (!nickname || nickname.length > 12) { err.textContent = '昵称需为 1–12 个字符。'; err.hidden = false; return; }
      if (ch.length > 1) { err.textContent = '印章字仅取 1 个字符。'; err.hidden = false; return; }
      var checked = form.querySelector('input[name=p05-avatar-color]:checked');
      var u = user();
      u.nickname = nickname;
      u.avatar = { char: ch || nickname.charAt(0), color: checked ? checked.value : 'qing' };
      YC.write(YC.STORE_KEYS.USER, u);
      err.hidden = true;
      syncHeader(); renderSide(); preview();
      YC.toast('个人信息已保存', 'success');
    });
    profileFill = fill;
    fill();
  }

  function bindPassword() {
    var form = $('p05-pwd-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!logged()) { YC.requireLogin(); return; }
      var err = $('p05-pwd-err');
      var old = $('p05-pwd-old').value, nw = $('p05-pwd-new').value, cf = $('p05-pwd-confirm').value;
      var u = user();
      function fail(m) { err.textContent = m; err.hidden = false; }
      if (!old) return fail('请输入当前密码。');
      if (u.pwdHash && hash(old) !== u.pwdHash) return fail('当前密码不正确，请重试或按下方说明排查。');
      if (nw.length < 6) return fail('新密码不少于 6 位，建议字母与数字组合。');
      if (nw === old) return fail('新密码不能与当前密码相同。');
      if (cf !== nw) return fail('两次输入的新密码不一致。');
      u.pwdHash = hash(nw);
      u.pwdChangedAt = nowStr();
      YC.write(YC.STORE_KEYS.USER, u);
      err.hidden = true;
      form.reset();
      renderAuth();
      YC.toast('密码已更新，下次登录请使用新密码。', 'success');
    });
  }

  function renderRole() {
    var box = $('p05-role-body');
    if (!box) return;
    var u = user(), role = logged() ? u.role : '';
    var h = '<div class="p05-roles">' +
      '<div class="p05-role-card' + (role === 'student' ? ' is-current' : '') + (pendingVol && role !== 'volunteer' ? ' is-picked' : '') + '">' +
      '<h3>学生' + (role === 'student' ? '<span class="p05-role-now">当前身份</span>' : '') + '</h3>' +
      '<p>预约、签到、临时离座与结束使用、信用积分与申诉、星标空间与自习社区互动。</p></div>' +
      '<div class="p05-role-card' + (role === 'volunteer' ? ' is-current' : '') + (pendingVol && role !== 'volunteer' ? ' is-picked' : '') + '">' +
      '<h3>志愿者' + (role === 'volunteer' ? '<span class="p05-role-now">当前身份</span>' : '') + '</h3>' +
      '<p>遗留物品协助与设施报修受理、现场核实与处置登记、巡检与交接。身份需后台开通。</p></div></div>';
    if (!logged()) {
      h += '<div class="p05-lock">尚未登录：请先在上方「登录与注册区」完成校园统一身份认证，再提交志愿者开通申请。' +
        '<a href="' + YC.pageHref('p05-01.html') + '">去登录 ↑</a></div>';
    } else if (role === 'volunteer') {
      h += '<div class="p05-role-actions"><span class="yc-small yc-muted">工作编号 ' + esc(u.workId || '—') +
        ' · 分管 ' + esc((u.areas || []).join('；')) + ' · 服务时段 ' + esc(u.shift || '—') + '</span>' +
        '<a class="yc-btn yc-btn--primary yc-btn--sm" href="' + YC.pageHref('p07.html') + '">进入志愿者工作台 →</a>' +
        '<button class="yc-btn yc-btn--sm" data-act="back-student">切换回学生身份</button></div>' +
        '<p class="yc-hint yc-mb-0">切换回学生后志愿者档案保留，可随时再次切换；退岗须在工作台完成交接并提交申请。</p>';
    } else if (role === 'admin') {
      h += '<div class="p05-role-actions"><span class="yc-small yc-muted">管理者身份由后台分配，本页不提供申请。</span>' +
        '<button class="yc-btn yc-btn--sm" data-act="back-student">切换回学生身份</button></div>';
    } else {
      h += '<div class="p05-role-actions">' +
        '<button class="yc-btn yc-btn--primary" data-act="apply-vol">提交志愿者开通申请</button>' +
        '<span class="yc-small yc-faint">提交后由团委后台审核开通，通常 1–2 个工作日。</span></div>' +
        '<p class="yc-hint yc-mb-0">岗位职责：接单 ≤ 30 分钟、到场核实 ≤ 2 小时、处置反馈 ≤ 24 小时；不得自行移动他人财物，异常占座须管理者复核。</p>';
    }
    box.innerHTML = h;
  }
  function bindRole() {
    var box = $('p05-role-body');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var u = user();
      if (!logged()) { YC.requireLogin(); return; }
      if (b.dataset.act === 'apply-vol') {
        u.role = 'volunteer';
        u.workId = u.workId || 'ZY-2026-012';
        u.areas = u.areas || ['第三教学楼 1–3 层', '新太阳学生中心 1–2 层'];
        u.shift = u.shift || '14:00 – 18:00';
        u.volunteerSince = nowStr();
        YC.write(YC.STORE_KEYS.USER, u);
        pendingVol = false;
        syncHeader(); renderSide(); renderRole();
        YC.toast('志愿者身份已开通，可进入志愿者工作台', 'success');
      }
      if (b.dataset.act === 'back-student') {
        u.role = 'student';
        YC.write(YC.STORE_KEYS.USER, u);
        syncHeader(); renderSide(); renderRole();
        YC.toast('已切换回学生身份', 'success');
      }
    });
    if (pendingVol && logged()) setTimeout(function () { jump(block('P05-01-04')); flash(block('P05-01-04')); }, 250);
  }

  /* ============================================================
     P05-02 信用与记录
     ============================================================ */
  function renderStars() {
    var c = credits();
    var now = $('p05-credit-now');
    if (now) {
      now.innerHTML = starsHTML(c.stars, 3) +
        '<span class="p05-credit-tier">' + TIERS[3 - c.stars][0] + ' · ' + (c.stars === 3 ? '信用良好' : c.stars === 0 ? '限制预约' : '违约提醒') + '</span>' +
        '<span class="p05-credit-points">信用积分 ' + c.points + ' · 明细 ' + c.records.length + ' 条</span>';
    }
    var tiers = $('p05-tiers');
    if (tiers) {
      tiers.innerHTML = TIERS.map(function (t, i) {
        return '<div class="' + (i === 3 - c.stars ? 'is-now' : '') + '"><dt>' + t[0] + '</dt><dd>' + t[1] + '</dd></div>';
      }).join('');
    }
    setText('p05-star-rule-note', '满分 3 星：初始 3 星，信用积分每净扣 5 分降 1 星、净加 5 分回升 1 星；学期末统一重置为 3 星。0 星期间同时仅可持有 1 个预约。');
  }

  function sortedRecords() {
    return credits().records.slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  function renderRecords() {
    var box = $('p05-rec-list');
    if (!box) return;
    var list = sortedRecords();
    if (!list.length) { box.innerHTML = '<div class="yc-empty">暂无加减分记录，按时履约即可累积信用积分。</div>'; return; }
    box.innerHTML = '<div class="p05-rec-head"><span>分值</span><span>事由</span><span>时长</span><span>时间</span></div>' +
      list.map(function (r) {
        return '<div class="p05-rec"><span class="p05-rec-delta ' + (r.delta >= 0 ? 'p05-rec-delta--up' : 'p05-rec-delta--down') + '">' +
          (r.delta > 0 ? '+' : '') + r.delta + '</span>' +
          '<span>' + esc(r.reason) + '</span>' +
          '<span class="p05-rec-min">' + (r.minutes ? r.minutes + ' 分钟' : '—') + '</span>' +
          '<span class="p05-rec-time">' + fmt(r.at) + '</span></div>';
      }).join('');
    var hint = $('p05-rec-demo');
    if (hint) hint.hidden = !credits().demoSeeded;
  }
  function renderRules() {
    var box = $('p05-rules');
    if (!box) return;
    var rules = D.creditsRules || [];
    box.innerHTML = '<table class="p05-rules"><thead><tr><th>行为</th><th>分值</th><th>说明</th></tr></thead><tbody>' +
      rules.map(function (r) {
        return '<tr><td>' + esc(ruleBehavior(r.behavior)) + '</td>' +
          '<td><span class="p05-rec-delta ' + (r.effect > 0 ? 'p05-rec-delta--up' : r.effect < 0 ? 'p05-rec-delta--down' : '') + '">' +
          (r.effect > 0 ? '+' : '') + r.effect + '</span></td>' +
          '<td>' + esc(r.note) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function fillAppealSelects() {
    var recSel = $('p05-ap-record');
    if (recSel) {
      var neg = sortedRecords().filter(function (r) { return r.delta < 0; });
      recSel.innerHTML = neg.length
        ? neg.map(function (r) { return '<option value="' + esc(r.at) + '">' + fmt(r.at) + ' · ' + esc(r.reason) + '（' + r.delta + '）</option>'; }).join('')
        : '<option value="">暂无可申诉的扣分记录</option>';
      recSel.disabled = !neg.length;
    }
    var seatSel = $('p05-ap-seat');
    if (seatSel && !seatSel.options.length) {
      seatSel.innerHTML = '<option value="">请选择座位编号</option>' + seatGroups(false);
    }
    var btn = $('p05-ap-submit');
    if (btn) btn.disabled = !(recSel && recSel.options.length && recSel.value);
  }
  function seatGroups(excludeStars) {
    var stars = YC.getStars(), groups = {}, order = [];
    YC.getSeats().forEach(function (s) {
      if (excludeStars && stars.indexOf(s.seat_id) >= 0) return;
      if (!groups[s.space_code]) { groups[s.space_code] = []; order.push(s.space_code); }
      groups[s.space_code].push(s);
    });
    return order.map(function (code) {
      var sp = YC.getSpace(code);
      return '<optgroup label="' + esc(sp ? sp.name : code) + '">' + groups[code].map(function (s) {
        return '<option value="' + esc(s.seat_id) + '">' + esc(s.seat_id) + ' · ' + esc(s.parent_name) + ' · ' + esc(s.position) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }

  function bindAppeal() {
    var form = $('p05-ap-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!YC.requireLogin()) return;
      var err = $('p05-ap-err');
      var recAt = $('p05-ap-record').value;
      var span = $('p05-ap-span').value.trim();
      var seat = $('p05-ap-seat').value;
      var reason = $('p05-ap-reason').value;
      var note = $('p05-ap-note').value.trim();
      function fail(m) { err.textContent = m; err.hidden = false; }
      if (!recAt) return fail('请选择要申诉的扣分记录。');
      if (!span) return fail('请填写预约时段，如 2026-12-11 14:00–16:00。');
      if (!seat) return fail('请选择座位编号。');
      if (!note) return fail('请填写申诉说明，便于管理者核实（建议不少于 10 字）。');
      err.hidden = true;
      var rec = sortedRecords().filter(function (r) { return r.at === recAt; })[0];
      var list = appeals();
      list.unshift({
        id: 'SS' + Date.now(), recordRef: recAt, recordReason: rec ? rec.reason : '',
        recordDelta: rec ? rec.delta : 0,
        seat: seat, span: span, reason: reason, note: note,
        status: '待审核', at: new Date().toISOString()
      });
      saveAppeals(list);
      $('p05-ap-span').value = '';
      $('p05-ap-note').value = '';
      YC.toast('申诉已提交，等待管理者审核', 'success');
      renderAppeals();
      setTimeout(function () { jump(block('P05-02-04')); }, 200);
    });
  }

  function renderAppeals() {
    var box = $('p05-appeal-list');
    if (!box) return;
    var list = appeals().slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    var admin = YC.param('role') === 'admin';
    setText('p05-appeal-count', list.length + ' 条');
    if (!list.length) {
      box.innerHTML = '<div class="yc-empty">暂无申诉记录。<br><span class="yc-small">对扣分判定有异议时，可在上方「申诉入口」提交材料。</span></div>';
      return;
    }
    box.innerHTML = list.map(function (a) {
      var actions = '';
      if (a.status === '待审核') {
        actions = '<button class="yc-btn yc-btn--sm" data-act="withdraw" data-id="' + esc(a.id) + '">撤销申诉</button>';
        if (admin) {
          actions += '<button class="yc-btn yc-btn--sm" data-act="approve" data-id="' + esc(a.id) + '">审核通过</button>' +
            '<button class="yc-btn yc-btn--sm" data-act="reject" data-id="' + esc(a.id) + '">审核驳回</button>';
        }
      }
      return '<div class="p05-appeal"><div class="p05-appeal-top"><span class="p05-appeal-id">' + esc(a.id) + '</span>' +
        '<span>' + esc(a.reason) + '</span>' + appealTag(a.status) + '</div>' +
        '<span class="p05-appeal-meta">扣分记录：' + esc(a.recordReason || a.recordRef) + '（' + (a.recordDelta || 0) + '） · 座位 ' + esc(a.seat) + ' · 时段 ' + esc(a.span) + '</span>' +
        '<span class="p05-appeal-note">' + esc(a.note) + '</span>' +
        '<span class="p05-appeal-meta">提交于 ' + fmt(a.at) + (a.reviewedAt ? ' · 审核于 ' + fmt(a.reviewedAt) : '') + (a.reviewNote ? ' · ' + esc(a.reviewNote) : '') + '</span>' +
        (actions ? '<span class="p05-appeal-actions">' + actions + '</span>' : '') +
        '</div>';
    }).join('');
  }
  function bindAppeals() {
    var box = $('p05-appeal-list');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var id = b.dataset.id, act = b.dataset.act;
      var list = appeals();
      var a = list.filter(function (x) { return x.id === id; })[0];
      if (!a) return;
      if (act === 'withdraw') {
        YC.modal('撤销申诉 ' + a.id, '<p class="yc-small yc-muted">撤销后该申诉不再进入审核队列，7 天窗口期内仍可重新提交。确认撤销？</p>', function () {
          saveAppeals(appeals().filter(function (x) { return x.id !== id; }));
          YC.toast('申诉已撤销', 'success');
          renderAppeals();
        });
        return;
      }
      if (act === 'approve') {
        a.status = '申诉通过';
        a.reviewedAt = new Date().toISOString();
        a.reviewNote = '材料核实无误，撤销原扣分并回补信用积分';
        saveAppeals(list);
        if (a.recordDelta) YC.addCredit(-a.recordDelta, '申诉通过回补：' + (a.recordReason || a.recordRef));
        YC.toast('申诉已通过，信用积分已回补', 'success');
        renderAppeals(); renderStars(); renderRecords(); fillAppealSelects();
        return;
      }
      if (act === 'reject') {
        a.status = '申诉驳回';
        a.reviewedAt = new Date().toISOString();
        a.reviewNote = '现有材料不足以推翻原判定，维持扣分';
        saveAppeals(list);
        YC.toast('申诉已驳回', 'warning');
        renderAppeals();
      }
    });
  }
  function bindCreditTab() {
    var map = { stars: 'P05-02-01', records: 'P05-02-02', appeal: 'P05-02-03', progress: 'P05-02-04' };
    var tab = YC.param('tab');
    if (!map[tab]) return;
    setTimeout(function () { jump(block(map[tab])); flash(block(map[tab])); }, 250);
  }

  /* ============================================================
     P05-03 星标与偏好设置
     ============================================================ */
  function renderStarList() {
    var box = $('p05-star-list');
    if (!box) return;
    var ids = YC.getStars();
    setText('p05-star-count', ids.length + ' 个星标座位');
    if (!ids.length) {
      box.innerHTML = '<div class="yc-empty">还没有星标空间。<br><span class="yc-small">去空间详情挑选常用座位，一键加入星标。</span><br><br>' +
        '<a class="yc-btn yc-btn--primary yc-btn--sm" href="' + YC.pageHref('p02-02.html') + '">去挑选座位 →</a></div>';
      return;
    }
    box.innerHTML = ids.map(function (id) {
      var s = YC.getSeat(id);
      if (!s) return '';
      return '<div class="p05-star-row"><span class="p05-star-id">' + esc(s.seat_id) + '</span>' +
        '<span class="p05-star-place yc-ellipsis">' + esc(s.space_name + ' · ' + s.parent_name + ' · ' + s.position + ' · ' + s.type) + '</span>' +
        YC.tag(s.status) +
        '<a class="yc-btn yc-btn--sm" href="' + YC.pageHref('p02-03.html') + '?seat=' + encodeURIComponent(s.seat_id) + '">快捷预约</a>' +
        '<button class="yc-btn yc-btn--sm" data-act="unstar" data-id="' + esc(s.seat_id) + '">移除</button></div>';
    }).join('');
  }
  function fillStarAdd() {
    var sel = $('p05-star-add');
    if (!sel) return;
    sel.innerHTML = '<option value="">选择要加入星标的座位…</option>' + seatGroups(true);
  }
  function bindStars() {
    var list = $('p05-star-list');
    if (list) list.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act=unstar]');
      if (!b) return;
      YC.toggleStar(b.dataset.id);
      YC.toast('已移除星标 ' + b.dataset.id, 'success');
      renderStarList(); fillStarAdd();
    });
    var btn = $('p05-star-add-btn');
    if (btn) btn.addEventListener('click', function () {
      var sel = $('p05-star-add');
      if (!sel.value) { YC.toast('请先选择要加入星标的座位', 'warning'); return; }
      YC.toggleStar(sel.value);
      YC.toast('已加入星标空间 ' + sel.value, 'success');
      renderStarList(); fillStarAdd();
    });
  }

  function bindTheme() {
    var radios = document.querySelectorAll('input[name=p05-theme]');
    if (!radios.length) return;
    var saved = null;
    try { saved = localStorage.getItem('yc-theme'); } catch (e) {}
    var cur = saved === 'light' || saved === 'dark' ? saved : 'system';
    var i;
    for (i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === cur;
    function apply(v) {
      try {
        if (v === 'system') localStorage.removeItem('yc-theme');
        else localStorage.setItem('yc-theme', v);
      } catch (e) {}
      var real = v === 'system' ? (YC.systemTheme ? YC.systemTheme() : 'light') : v;
      document.documentElement.dataset.theme = real;
      YC.toast(v === 'system' ? '已跟随系统主题（当前：' + (real === 'dark' ? '银河自习室' : '国画清雅') + '）'
        : '已切换到' + (v === 'dark' ? '银河自习室（深色）' : '国画清雅（浅色）') + '主题', 'success');
    }
    for (i = 0; i < radios.length; i++) {
      radios[i].addEventListener('change', function () { if (this.checked) apply(this.value); });
    }
  }

  function bindLang() {
    var sel = $('p05-lang');
    if (!sel) return;
    var saved = 'zh-CN';
    try { saved = localStorage.getItem(K_LANG) || 'zh-CN'; } catch (e) {}
    sel.value = saved === 'en' ? 'en' : 'zh-CN';
    document.documentElement.lang = sel.value;
    sel.addEventListener('change', function () {
      try { localStorage.setItem(K_LANG, sel.value); } catch (e) {}
      document.documentElement.lang = sel.value;
      if (sel.value === 'en') YC.toast('语言偏好已保存为 English。', 'warning');
      else YC.toast('界面语言已切换为简体中文', 'success');
    });
  }

  /* ---------- 启动 ---------- */
  renderSide();
  if (PAGE === 'P05') {
    renderCarousel(); renderSummary(); renderEntries(); bindOverviewTab();
  }
  if (PAGE === 'P05-01') {
    renderAuth(); bindProfile(); bindPassword(); renderRole(); bindRole();
    var authBox = $('p05-auth-body');
    if (authBox) authBox.addEventListener('click', onAuthClick);
  }
  if (PAGE === 'P05-02') {
    renderStars(); renderRecords(); renderRules();
    fillAppealSelects(); bindAppeal(); renderAppeals(); bindAppeals(); bindCreditTab();
  }
  if (PAGE === 'P05-03') {
    renderStarList(); fillStarAdd(); bindStars(); bindTheme(); bindLang();
  }
})();