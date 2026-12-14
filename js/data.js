/* ============================================================
   data.js — 数据读取与本地状态封装
   · 静态数据来自 window.YC_DATA（data/*.data.js 加载）
   · 座位状态覆盖存 localStorage（跨页面/跨标签保留；旧 session 值首次读取时迁移）
   · 用户/星标/预约/签到/信用/工单/帖子存 localStorage
   公共文件，吴迪主笔
   ============================================================ */

(function (global) {
  'use strict';

  var YC = global.YC = global.YC || {};
  var D = global.YC_DATA = global.YC_DATA || {};

  function read(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v ? JSON.parse(v) : (fallback !== undefined ? fallback : null);
    } catch (e) { return fallback !== undefined ? fallback : null; }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      emit('yc:data', { key: key });   // 同标签页写入不会触发 storage，必须显式通知
    } catch (e) {}
  }
  function remove(key) {
    try {
      localStorage.removeItem(key);
      emit('yc:data', { key: key });
    } catch (e) {}
  }

  /* ---------- 存储键 ---------- */
  var K = {
    USER: 'yc-user', STARS: 'yc-stars', BOOKINGS: 'yc-bookings',
    CHECKIN: 'yc-checkin', CREDITS: 'yc-credits', TICKETS: 'yc-tickets',
    POSTS: 'yc-posts', READ: 'yc-notices-read', TASKS: 'yc-tasks',
    SEAT_OVERRIDE: 'yc-seat-overrides'
  };

  /* ---------- 轻量事件总线 ---------- */
  var _handlers = {};
  function on(evt, fn) {
    if (typeof fn !== 'function') return;
    (_handlers[evt] = _handlers[evt] || []).push(fn);
  }
  function emit(evt, payload) {
    (_handlers[evt] || []).forEach(function (fn) { try { fn(payload); } catch (e) {} });
  }

  // 跨标签页同步：storage 事件只在“其他文档”触发
  var DATA_KEYS = [K.STARS, K.BOOKINGS, K.CHECKIN, K.CREDITS, K.TICKETS,
    K.POSTS, K.READ, K.TASKS, K.SEAT_OVERRIDE];
  window.addEventListener('storage', function (e) {
    if (e.key && DATA_KEYS.indexOf(e.key) >= 0) {
      emit('yc:data', { key: e.key, fromStorage: true });
    }
  });

  /* ---------- 座位 ---------- */
  function getSeats() {
    var ov = read(K.SEAT_OVERRIDE, null);
    if (!ov) {
      // 兼容旧版 sessionStorage 覆盖：首次读取时迁移到 localStorage
      ov = readSession(K.SEAT_OVERRIDE, {});
      if (ov && Object.keys(ov).length) write(K.SEAT_OVERRIDE, ov);
    }
    return (D.seats || []).map(function (s) {
      return Object.assign({}, s, { status: ov[s.seat_id] || s.status });
    });
  }
  function getSeat(id) {
    return getSeats().filter(function (s) { return s.seat_id === id; })[0] || null;
  }
  function readSession(key, fallback) {
    try { var v = sessionStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function setSeatStatus(seatId, status) {
    if (YC.STATUS && YC.STATUS.indexOf(status) < 0) return false;
    var ov = read(K.SEAT_OVERRIDE, {});
    ov[seatId] = status;
    write(K.SEAT_OVERRIDE, ov);
    return true;
  }
  function countBySpace(spaceCode) {
    var seats = getSeats().filter(function (s) { return s.space_code === spaceCode; });
    var free = seats.filter(function (s) { return s.status === '空闲'; }).length;
    var total = seats.length;
    var rate = total ? Math.round((total - free) / total * 100) : 0;
    return { total: total, free: free, rate: rate, level: rate < 40 ? '舒缓' : (rate < 70 ? '适中' : '繁忙') };
  }

  /* ---------- 楼宇 ---------- */
  function getSpaces() { return D.spaces || []; }
  function getSpace(code) {
    return getSpaces().filter(function (s) { return s.code === code; })[0] || null;
  }

  /* ---------- 星标 ---------- */
  var DEFAULT_STARS = ['J1A-R1-01', 'J1A-R1-02', 'J1B-R1-04', 'J1A-R2-03'];
  function getStars() {
    var s = read(K.STARS, null);
    if (!s) { s = DEFAULT_STARS.slice(); write(K.STARS, s); }
    return s;
  }
  function setStars(list) {
    write(K.STARS, Array.isArray(list) ? list.slice() : []);
    return getStars();
  }
  function setStar(seatId, on) {
    var s = getStars(), i = s.indexOf(seatId);
    if (on && i < 0) s.push(seatId);
    if (!on && i >= 0) s.splice(i, 1);
    write(K.STARS, s);
    return s;
  }
  function toggleStar(seatId) {
    var s = getStars();
    return setStar(seatId, s.indexOf(seatId) < 0);
  }

  /* ---------- 预约与签到（P02-03 / P03） ---------- */
  function book(seatId, start, end) {
    var list = read(K.BOOKINGS, []);
    var rec = {
      id: 'YY' + Date.now(), seat_id: seatId,
      start: start || '14:00', end: end || '16:00',
      status: 'active', createdAt: new Date().toISOString()
    };
    list.push(rec); write(K.BOOKINGS, list);
    setSeatStatus(seatId, '已预约');
    return rec;
  }
  function currentBooking() {
    var list = read(K.BOOKINGS, []);
    return list.filter(function (b) { return b.status === 'active'; })[0] || null;
  }
  function checkin(seatId) {
    var rec = { seat_id: seatId, state: 'using', startAt: Date.now(), leaveUntil: null };
    write(K.CHECKIN, rec);
    setSeatStatus(seatId, '使用中');
    var list = read(K.BOOKINGS, []);
    list.forEach(function (b) { if (b.seat_id === seatId && b.status === 'active') b.status = 'checked-in'; });
    write(K.BOOKINGS, list);
    return rec;
  }
  function temporaryLeave(minutes) {
    var rec = read(K.CHECKIN, null);
    if (!rec) return null;
    rec.state = 'away';
    rec.leaveUntil = Date.now() + (minutes || 30) * 60 * 1000;
    write(K.CHECKIN, rec);
    setSeatStatus(rec.seat_id, '临时保留');
    return rec;
  }
  function returnConfirm() {
    var rec = read(K.CHECKIN, null);
    if (!rec) return null;
    rec.state = 'using'; rec.leaveUntil = null;
    write(K.CHECKIN, rec);
    setSeatStatus(rec.seat_id, '使用中');
    return rec;
  }
  function endUse() {
    var rec = read(K.CHECKIN, null);
    if (!rec) return null;
    var minutes = Math.round((Date.now() - rec.startAt) / 60000);
    setSeatStatus(rec.seat_id, '空闲');
    remove(K.CHECKIN);
    addCredit(1, '按时履约结束使用', minutes);
    return { minutes: minutes };
  }

  /* ---------- 信用 ---------- */
  function getCredits() { return read(K.CREDITS, { stars: 3, points: 0, records: [] }); }
  function addCredit(delta, reason, minutes) {
    var c = getCredits();
    c.points += delta;
    c.stars = Math.max(0, Math.min(3, 3 + Math.floor(c.points / 5)));
    c.records.unshift({ delta: delta, reason: reason, minutes: minutes || null, at: new Date().toISOString() });
    write(K.CREDITS, c); return c;
  }

  /* ---------- 公告已读 / 工单 / 帖子 ---------- */
  function markNoticeRead(id) {
    var r = read(K.READ, []);
    if (r.indexOf(id) < 0) { r.push(id); write(K.READ, r); }
    if (YC.renderHeader) YC.renderHeader();
  }
  function getNotices() { return D.notices || []; }
  function getTickets() { return read(K.TICKETS, []); }
  function addTicket(t) { var l = getTickets(); t.id = t.id || ('BR' + Date.now()); t.status = '已提交'; l.unshift(t); write(K.TICKETS, l); return t; }
  function getPosts() {
    var base = D.posts || [], extra = read(K.POSTS, []);
    return extra.concat(base);
  }
  function addPost(p) { var l = read(K.POSTS, []); p.id = p.id || ('SQ' + Date.now()); p.date = new Date().toISOString().slice(0,10); l.unshift(p); write(K.POSTS, l); return p; }
  function getTasks() { return read(K.TASKS, D.tasks || []); }

  /* ---------- 暴露 ---------- */
  Object.assign(YC, {
    STORE_KEYS: K,
    read: read, write: write, remove: remove,
    on: on, emit: emit,
    getSeats: getSeats, getSeat: getSeat, setSeatStatus: setSeatStatus, countBySpace: countBySpace,
    getSpaces: getSpaces, getSpace: getSpace,
    getStars: getStars, setStars: setStars, setStar: setStar, toggleStar: toggleStar, DEFAULT_STARS: DEFAULT_STARS,
    book: book, currentBooking: currentBooking,
    checkin: checkin, temporaryLeave: temporaryLeave, returnConfirm: returnConfirm, endUse: endUse,
    getCredits: getCredits, addCredit: addCredit,
    markNoticeRead: markNoticeRead, getNotices: getNotices,
    getTickets: getTickets, addTicket: addTicket,
    getPosts: getPosts, addPost: addPost, getTasks: getTasks
  });
})(window);
