/* ============================================================
   p06.js — 自习社区 P06 私有脚本
   负责人：张斓馨。
   信息流：类型筛选（含「互助问答」）+ 最新/热度排序 + 帖内评论互动区（P06-04 移入帖下）
   侧栏「我的互动」：查看我点赞/我收藏的帖子
   侧栏：发帖（P06-02，支持本机插入图片）／座位星级评价（P06-03，同步为环境评价帖）／社区速览
   本机存储：yc-post-likes / yc-post-favs / yc-post-comments / yc-comment-likes / yc-reviews
   ============================================================ */

(function () {
  'use strict';
  var YC = window.YC;
  if (!YC) return;

  var K_LIKES = 'yc-post-likes';
  var K_FAVS = 'yc-post-favs';
  var K_COMMENTS = 'yc-post-comments';
  var K_CLIKES = 'yc-comment-likes';
  var K_REVIEWS = 'yc-reviews';

  var CATS = ['座位推荐', '环境评价', '经验分享', '失物招领', '互助问答'];
  var CAT_COLOR = {
    '座位推荐': 'var(--yc-primary)',
    '环境评价': 'var(--yc-info)',
    '经验分享': 'var(--yc-warning)',
    '失物招领': 'var(--yc-accent)',
    '互助问答': 'var(--yc-accent-2)'
  };
  var TYPE_MAP = {
    '座位推荐': '座位推荐',
    '空间环境评价': '环境评价',
    '环境评价': '环境评价',
    '自习经验分享': '经验分享',
    '经验分享': '经验分享',
    '社区交流内容': '失物招领',
    '失物招领': '失物招领',
    '提问': '互助问答',
    '互助问答': '互助问答'
  };
  var SCORE_LABEL = { facility: '设施', quiet: '安静度', light: '照明', socket: '插座' };
  var RATE_ROWS = [['facility', '设施'], ['quiet', '安静度'], ['light', '照明']];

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
  function todayStr() { return nowStr().slice(0, 10); }
  function reduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function smooth() { return reduced() ? 'auto' : 'smooth'; }
  function icon(name, size) {
    var paths = {
      heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
      comment: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z',
      flame: 'M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.68-2.54.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.76-4.86 4.76z',
      pin: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
      book: 'M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z',
      image: 'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z'
    };
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
  }
  function avClass(name) {
    var h = 0, s = String(name || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return 'p06-av-' + (h % 6);
  }
  function me() {
    var u = YC.getUser();
    return (u && u.loggedIn && u.name) ? u.name : '匿名同学';
  }
  function starsText(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); }

  /* ---------- 本机存储 ---------- */
  function likes() { var l = YC.read(K_LIKES, []); return Array.isArray(l) ? l : []; }
  function isLiked(id) { return likes().indexOf(id) >= 0; }
  function toggleLike(id) {
    var l = likes(), i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    YC.write(K_LIKES, l);
    return i < 0;
  }
  function favs() { var l = YC.read(K_FAVS, []); return Array.isArray(l) ? l : []; }
  function isFav(id) { return favs().indexOf(id) >= 0; }
  function toggleFav(id) {
    var l = favs(), i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    YC.write(K_FAVS, l);
    return i < 0;
  }
  function commentStore() { var o = YC.read(K_COMMENTS, {}); return (o && typeof o === 'object') ? o : {}; }
  function myComments(id) { var l = commentStore()[id]; return Array.isArray(l) ? l : []; }
  function allComments(p) { return (p.comments || []).concat(myComments(p.id)); }
  function cLikes() { var o = YC.read(K_CLIKES, {}); return (o && typeof o === 'object') ? o : {}; }
  function reviews() { var l = YC.read(K_REVIEWS, []); return Array.isArray(l) ? l : []; }

  /* ---------- 页面状态 ---------- */
  var tabParam = YC.param('tab');
  if (tabParam === '提问') tabParam = '互助问答';
  var state = {
    filter: (tabParam === '全部' || CATS.indexOf(tabParam) >= 0) ? tabParam : '全部',
    scope: tabParam === '点赞' ? 'liked' : (tabParam === '收藏' ? 'fav' : 'all'),
    sort: 'new',
    expanded: {},
    openId: YC.param('id') || '',
    replyTo: null,
    draftName: '',
    draftText: '',
    popId: ''
  };

  var listEl = document.getElementById('p06-list');
  var chipsEl = document.getElementById('p06-chips');
  var sortEl = document.querySelector('.p06-sort');
  var commentsEl = document.getElementById('p06-comments');
  var layoutEl = document.querySelector('.p06-layout');
  var statsEl = document.getElementById('p06-stats');
  var revListEl = document.getElementById('p06-rev-list');
  var mineActsEl = document.getElementById('p06-mine-acts');
  var feedEl = document.querySelector('.p06-feed');
  if (!listEl || !commentsEl) return;

  var SPACE_OPTS = (function () {
    var seen = {}, out = ['图书馆'];
    YC.getSeats().forEach(function (s) {
      if (!seen[s.space_name]) { seen[s.space_name] = 1; out.push(s.space_name); }
    });
    return out;
  })();

  /* ---------- 数据视图 ---------- */
  function posts() {
    return YC.getPosts().map(function (p, i) {
      var cat = TYPE_MAP[p.type] || (CATS.indexOf(p.type) >= 0 ? p.type : '经验分享');
      var cs = allComments(p);
      var liked = isLiked(p.id);
      var faved = isFav(p.id);
      return Object.assign({}, p, {
        cat: cat, cs: cs, liked: liked, faved: faved, idx: i,
        heat: (p.likes || 0) + cs.length * 2 + (liked ? 1 : 0) + (faved ? 1 : 0)
      });
    });
  }
  function visible() {
    var list = posts().filter(function (p) {
      if (state.scope === 'liked' && !p.liked) return false;
      if (state.scope === 'fav' && !p.faved) return false;
      return state.filter === '全部' || p.cat === state.filter;
    });
    list.sort(function (a, b) {
      if (state.sort === 'heat') {
        return (b.heat - a.heat) || (a.date < b.date ? 1 : a.date > b.date ? -1 : a.idx - b.idx);
      }
      return (a.date < b.date ? 1 : a.date > b.date ? -1 : a.idx - b.idx);
    });
    return list;
  }
  function findPost(id) {
    return posts().filter(function (p) { return p.id === id; })[0] || null;
  }

  /* ---------- 渲染：帖子卡片 ---------- */
  function cardHTML(p, animate, i) {
    var open = state.openId === p.id;
    var full = String(p.content || '');
    var isLong = full.length > 90;
    var shown = (isLong && !state.expanded[p.id]) ? full.slice(0, 90) + '……' : full;
    var h = '<article class="p06-post' + (open ? ' is-open' : '') + (animate ? ' p06-rise' : '') + '"' +
      ' data-id="' + esc(p.id) + '" data-cat="' + esc(p.cat) + '"' +
      ' style="--c:' + CAT_COLOR[p.cat] + (animate ? ';--pd:' + Math.min(i * 0.05, 0.3).toFixed(2) + 's' : '') + '">';
    h += '<div class="p06-post-top"><span class="p06-type">' + esc(p.cat) + '</span>' +
      (p.space ? '<span class="p06-space">' + icon('pin', 11) + esc(p.space) + '</span>' : '') +
      '<span class="p06-date">' + esc(p.date) + '</span></div>';
    h += '<button type="button" class="p06-title" data-act="open">' + esc(p.title) + '</button>';
    h += '<div class="p06-meta"><span class="p06-av ' + avClass(p.author) + '">' + esc(String(p.author || '匿').charAt(0)) + '</span>' +
      '<span>' + esc(p.author) + '</span>' +
      (p.author === me() ? '<span class="p06-mine-badge">我</span>' : '') + '</div>';
    h += '<p class="p06-content">' + esc(shown) +
      (isLong ? '<button type="button" class="p06-expand" data-act="expand">' + (state.expanded[p.id] ? '收起' : '展开全文') + '</button>' : '') + '</p>';
    if (p.score) {
      h += '<div class="p06-scores">' + Object.keys(p.score).map(function (k) {
        return '<span class="p06-score">' + (SCORE_LABEL[k] || k) + ' <strong>' + esc(p.score[k]) + '★</strong></span>';
      }).join('') + (p.avoid ? '<span class="p06-avoid-flag">避雷评价</span>' : '') + '</div>';
    } else if (p.avoid) {
      h += '<div class="p06-scores"><span class="p06-avoid-flag">避雷评价</span></div>';
    }
    var realPics = Array.isArray(p.photoList) ? p.photoList.slice(0, 9) : [];
    var fakePics = Math.max(0, Math.min(9, p.photos || 0) - realPics.length);
    if (realPics.length || fakePics) {
      h += '<div class="p06-photos">' + realPics.map(function (src, k) {
        return '<button type="button" class="p06-photo p06-photo--img" data-act="photo" data-idx="' + k +
          '" aria-label="查看帖子图片 ' + (k + 1) + '"><img src="' + esc(src) + '" alt="帖子图片 ' + (k + 1) + '" loading="lazy"></button>';
      }).join('') + Array.apply(null, Array(fakePics)).map(function (_, k) {
        return '<span class="p06-photo">图 ' + (realPics.length + k + 1) + '</span>';
      }).join('') + '</div>';
    }
    h += '<div class="p06-foot">' +
      '<button type="button" class="p06-act p06-like' + (p.liked ? ' is-mine' : '') + (state.popId === p.id ? ' p06-pop' : '') + '" data-act="like" aria-pressed="' + p.liked + '">' +
      icon('heart', 15) + '<span>' + ((p.likes || 0) + (p.liked ? 1 : 0)) + '</span></button>' +
      '<button type="button" class="p06-act p06-comment-btn' + (open ? ' is-open' : '') + '" data-act="open">' +
      icon('comment', 14) + '<span>' + p.cs.length + ' 评论</span></button>' +
      '<button type="button" class="p06-act p06-fav' + (p.faved ? ' is-mine' : '') + '" data-act="fav" aria-pressed="' + p.faved + '">' +
      icon('book', 14) + '<span>' + (p.faved ? '已收藏' : '收藏') + '</span></button>' +
      (state.sort === 'heat' ? '<span class="p06-heat">' + icon('flame', 13) + '热度 ' + p.heat + '</span>' : '') +
      '</div></article>';
    return h;
  }

  /* ---------- 渲染：评论互动区 ---------- */
  function commentsHTML(p) {
    var cl = cLikes();
    var h = '<div class="p06-comments-head"><h3>评论互动区</h3>' +
      '<span class="p06-c-count">' + p.cs.length + ' 条</span>' +
      '<button type="button" class="yc-btn yc-btn--sm" data-act="close">收起</button></div>';
    h += '<div class="p06-c-list p06-scroll">';
    if (!p.cs.length) {
      h += '<p class="yc-small yc-faint yc-mb-0">还没有评论，来盖第一层楼。</p>';
    } else {
      h += p.cs.map(function (c, idx) {
        var key = p.id + ':' + idx;
        var mine = !!cl[key];
        return '<div class="p06-c-item"><span class="p06-av ' + avClass(c.author) + '">' + esc(String(c.author || '匿').charAt(0)) + '</span>' +
          '<div><div class="p06-c-head"><span class="p06-c-author">' + esc(c.author) + '</span>' +
          (c.author === me() ? '<span class="p06-mine-badge">我</span>' : '') +
          (c.replyTo ? '<span class="p06-c-reply-to">回复 @' + esc(c.replyTo) + '</span>' : '') +
          '<span class="p06-c-time">' + esc(c.at || p.date) + '</span></div>' +
          '<p class="p06-c-text">' + esc(c.text) + '</p>' +
          '<div class="p06-c-acts">' +
          '<button type="button" class="p06-c-act" data-act="reply" data-author="' + esc(c.author) + '">回复</button>' +
          '<button type="button" class="p06-c-act' + (mine ? ' is-mine' : '') + '" data-act="clike" data-idx="' + idx + '">' +
          icon('heart', 12) + ((c.likes || 0) + (mine ? 1 : 0)) + '</button>' +
          '</div></div></div>';
      }).join('');
    }
    h += '</div>';
    h += '<form class="p06-c-form" data-cform>' +
      (state.replyTo ? '<p class="p06-replying">回复 @' + esc(state.replyTo) +
        '<button type="button" data-act="cancel-reply" aria-label="取消回复">✕</button></p>' : '') +
      '<div class="p06-c-form-grid">' +
      '<div class="yc-field"><label>昵称</label><input data-cname maxlength="12" value="' + esc(state.draftName || me()) + '"></div>' +
      '<div class="yc-field"><label>评论内容</label><textarea data-ctext placeholder="' +
      (state.replyTo ? '回复 @' + esc(state.replyTo) + '：' : '写下你的补充、回答或感谢…') + '">' + esc(state.draftText) + '</textarea></div>' +
      '</div><div class="p06-c-form-foot">' +
      '<p class="yc-error-text yc-mb-0" data-cerr hidden></p>' +
      '<button type="submit" class="yc-btn yc-btn--primary yc-btn--sm">发布评论</button>' +
      '</div></form>';
    return h;
  }

  /* ---------- 渲染：侧栏 ---------- */
  function renderSide() {
    var all = posts();
    var minePosts = YC.read(YC.STORE_KEYS.POSTS, []).filter(function (p) { return p.author === me(); }).length;
    var today = all.filter(function (p) { return p.date === todayStr(); }).length;
    var revs = reviews();
    function tile(label, n, color) {
      return '<div class="p06-stat" style="--sc:' + color + '"><div class="p06-stat-num">' + n + '</div>' +
        '<div class="p06-stat-label">' + label + '</div></div>';
    }
    statsEl.innerHTML =
      tile('帖子数', all.length, 'var(--yc-primary)') +
      tile('今日新增', today, 'var(--yc-info)') +
      tile('我的发帖', minePosts, 'var(--yc-warning)') +
      tile('我的评价', revs.length, 'var(--yc-accent-2)');
    document.getElementById('p06-rev-count').textContent = revs.length;
    revListEl.innerHTML = revs.length ? revs.slice(0, 4).map(function (r) {
      return '<button type="button" class="p06-rev-item" data-goto="' + esc(r.postId || '') + '">' +
        '<span class="p06-rev-top"><span class="p06-rev-seat">' + esc(r.seat) + '</span>' +
        '<span class="p06-rev-stars">' + starsText(Math.round(r.avg)) + '</span>' +
        (r.avoid ? '<span class="p06-avoid-flag">避雷评价</span>' : '') + '</span>' +
        '<span class="p06-rev-text">' + esc(r.text) + '</span></button>';
    }).join('') : '<p class="p06-rev-empty">还没有评价。坐过的位置，值得一条真实的星级记录。</p>';

    var mineEl = document.getElementById('p06-mine-acts');
    if (mineEl) {
      mineEl.innerHTML =
        '<button type="button" class="p06-mine-act' + (state.scope === 'liked' ? ' is-active' : '') + '" data-mine="liked">' +
        '<span class="p06-mine-ico" style="--c:var(--yc-warning)">' + icon('heart', 14) + '</span>' +
        '<span class="p06-mine-label">我点赞的</span>' +
        '<span class="p06-mine-count">' + all.filter(function (p) { return p.liked; }).length + '</span></button>' +
        '<button type="button" class="p06-mine-act' + (state.scope === 'fav' ? ' is-active' : '') + '" data-mine="fav">' +
        '<span class="p06-mine-ico" style="--c:var(--yc-primary-2)">' + icon('book', 14) + '</span>' +
        '<span class="p06-mine-label">我收藏的</span>' +
        '<span class="p06-mine-count">' + all.filter(function (p) { return p.faved; }).length + '</span></button>';
    }
  }

  /* ---------- 总渲染 ---------- */
  function render(animate) {
    var all = posts(), list = visible();
    chipsEl.innerHTML = [['全部', all.length]].concat(CATS.map(function (c) {
      return [c, all.filter(function (p) { return p.cat === c; }).length];
    })).map(function (it) {
      var color = it[0] === '全部' ? 'var(--yc-primary)' : CAT_COLOR[it[0]];
      var active = state.scope === 'all' && state.filter === it[0];
      return '<button type="button" class="p06-chip' + (active ? ' is-active' : '') + '"' +
        ' data-cat="' + esc(it[0]) + '" style="--c:' + color + '">' + esc(it[0]) +
        '<span class="p06-chip-count">' + it[1] + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(sortEl.children, function (b) {
      b.classList.toggle('is-active', b.dataset.sort === state.sort);
    });
    document.getElementById('p06-count').textContent =
      '共 ' + all.length + ' 帖 · 当前 ' + list.length + ' 帖' +
      (state.scope === 'liked' ? ' · 我点赞的' : state.scope === 'fav' ? ' · 我收藏的' : '');

    if (!list.length) {
      var emptyMsg = state.scope === 'liked'
        ? '你还没有点赞过帖子。<br><span class="yc-small">去信息流逛逛，遇到喜欢的内容点个赞。</span>'
        : state.scope === 'fav'
          ? '你还没有收藏帖子。<br><span class="yc-small">点击帖子下方的「收藏」，之后就能在这里快速找到。</span>'
          : '「' + esc(state.filter) + '」分类下还没有帖子。<br><span class="yc-small">换个分类看看，或成为第一个分享的人。</span>';
      var emptyBtn = state.scope !== 'all'
        ? '<button type="button" class="yc-btn yc-btn--primary yc-btn--sm" data-act="reset">回到全部帖子</button>'
        : '<button type="button" class="yc-btn yc-btn--primary yc-btn--sm" data-act="newpost">发布第一帖</button>';
      listEl.innerHTML = '<div class="yc-empty p06-empty"><div class="p06-empty-art">窗</div>' +
        emptyMsg + '<br>' + emptyBtn + '</div>';
    } else {
      listEl.innerHTML = list.map(function (p, i) { return cardHTML(p, animate, i); }).join('');
    }

    /* P06-04 评论互动区：移入当前打开的帖子卡片下方 */
    var open = state.openId ? findPost(state.openId) : null;
    if (open && list.some(function (p) { return p.id === open.id; })) {
      commentsEl.innerHTML = commentsHTML(open);
      commentsEl.hidden = false;
      var card = listEl.querySelector('.p06-post[data-id="' + open.id + '"]');
      if (card) card.insertAdjacentElement('afterend', commentsEl);
    } else {
      if (open) state.openId = '';
      commentsEl.hidden = true;
      layoutEl.appendChild(commentsEl);
    }
    renderSide();
    state.popId = '';
  }

  function scrollToPost(id) {
    var el = listEl.querySelector('.p06-post[data-id="' + id + '"]');
    if (el) el.scrollIntoView({ behavior: smooth(), block: 'start' });
  }
  function focusCommentBox() {
    var t = commentsEl.querySelector('[data-ctext]');
    if (t) t.focus();
  }
  function modalErr(mask, msg) {
    var el = mask.querySelector('[data-err]');
    if (el) { el.textContent = msg; el.hidden = false; }
    return false;
  }

  /* ---------- 图片压缩：插入的图片压到 1000px 内 JPEG 再随帖存本机 ---------- */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var scale = Math.min(1, 1000 / Math.max(img.width, img.height));
          var cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.width * scale));
          cv.height = Math.max(1, Math.round(img.height * scale));
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(url);
          resolve(cv.toDataURL('image/jpeg', 0.72));
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image decode failed')); };
      img.src = url;
    });
  }

  /* ---------- P06-02 发帖 ---------- */
  function openPostModal() {
    var picked = [];
    var MAX_PHOTOS = 9;
    var mask = YC.modal('发布新帖',
      '<div class="yc-form">' +
      '<div class="yc-field"><label>帖子类型</label><select data-type>' +
      CATS.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
      '<div class="yc-field"><label>标题（必填）</label><input data-title maxlength="60" placeholder="一句话说清推荐 / 评价 / 经验 / 问答 / 失物"></div>' +
      '<div class="yc-field"><label>正文（必填）</label><textarea data-content placeholder="位置、时段、真实体验；互助问答请写清背景与具体问题；失物招领请写清物品特征与存放处"></textarea></div>' +
      '<div class="yc-field"><label>关联空间（可选）</label><select data-space><option value="">不关联空间</option>' +
      SPACE_OPTS.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select></div>' +
      '<div class="yc-field"><label>图片数量（模拟上传）</label><input type="number" data-photos min="0" max="9" value="0"></div>' +
      '<div class="yc-field"><label>插入图片（可选）</label>' +
      '<div class="p06-pick-row">' +
      '<button type="button" class="yc-btn yc-btn--sm" data-pick>' + icon('image', 14) + '插入图片</button>' +
      '<span class="yc-hint" data-pick-hint>支持 JPG/PNG/WebP 等图片，最多 ' + MAX_PHOTOS + ' 张；图片压缩后随帖保存在本机。</span>' +
      '<input type="file" accept="image/*" multiple data-file hidden>' +
      '</div>' +
      '<div class="p06-pick-grid" data-preview hidden></div>' +
      '</div>' +
      '<p class="yc-hint">发布后以「' + esc(me()) + '」署名展示在信息流顶部；请遵守社区公约，不发布他人隐私。</p>' +
      '<p class="yc-error-text" data-err hidden></p></div>',
      function (m) {
        var title = m.querySelector('[data-title]').value.trim();
        var content = m.querySelector('[data-content]').value.trim();
        if (!title) return modalErr(m, '请填写标题。');
        if (!content) return modalErr(m, '请填写正文内容。');
        if (JSON.stringify(picked).length > 3500000) return modalErr(m, '图片总量过大，请减少图片后再试。');
        var photos = Math.max(0, Math.min(9, parseInt(m.querySelector('[data-photos]').value, 10) || 0));
        photos = Math.max(photos, picked.length);
        var p = YC.addPost({
          title: title, type: m.querySelector('[data-type]').value,
          author: me(), likes: 0, comments: [],
          content: content, space: m.querySelector('[data-space]').value,
          photos: photos, photoList: picked.slice()
        });
        state.filter = '全部'; state.scope = 'all'; state.sort = 'new'; state.openId = '';
        render(true);
        YC.toast('发布成功，新帖已置顶', 'success');
        scrollToPost(p.id);
      });

    var fileEl = mask.querySelector('[data-file]');
    var gridEl = mask.querySelector('[data-preview]');
    var hintEl = mask.querySelector('[data-pick-hint]');
    function paintPicked() {
      gridEl.hidden = !picked.length;
      gridEl.innerHTML = picked.map(function (src, i) {
        return '<span class="p06-pick-item"><img src="' + src + '" alt="已插入图片 ' + (i + 1) + '">' +
          '<button type="button" data-del="' + i + '" aria-label="移除图片 ' + (i + 1) + '">✕</button></span>';
      }).join('');
      mask.querySelector('[data-photos]').value = picked.length;
      hintEl.textContent = picked.length
        ? '已插入 ' + picked.length + ' 张图片，将随帖压缩保存在本机。'
        : '支持 JPG/PNG/WebP 等图片，最多 ' + MAX_PHOTOS + ' 张；图片压缩后随帖保存在本机。';
    }
    mask.addEventListener('click', function (e) {
      if (e.target.closest('[data-pick]')) { fileEl.click(); return; }
      var del = e.target.closest('[data-del]');
      if (del) {
        picked.splice(parseInt(del.dataset.del, 10), 1);
        paintPicked();
      }
    });
    fileEl.addEventListener('change', function () {
      var files = Array.prototype.slice.call(fileEl.files || []).filter(function (f) {
        return /^image\//.test(f.type || '');
      });
      fileEl.value = '';
      if (!files.length) return;
      var room = MAX_PHOTOS - picked.length;
      if (room <= 0) { YC.toast('最多插入 ' + MAX_PHOTOS + ' 张图片', 'warning'); return; }
      if (files.length > room) YC.toast('最多插入 ' + MAX_PHOTOS + ' 张图片，已保留前 ' + room + ' 张', 'warning');
      Promise.all(files.slice(0, room).map(compressImage)).then(function (urls) {
        picked = picked.concat(urls);
        paintPicked();
      }).catch(function () {
        YC.toast('有图片读取失败，请换一张试试', 'error');
      });
    });
  }

  /* ---------- P06-03 座位评价 ---------- */
  function openReviewModal() {
    var ratings = { facility: 0, quiet: 0, light: 0 };
    var groups = {};
    YC.getSeats().forEach(function (s) {
      (groups[s.space_name] = groups[s.space_name] || []).push(s);
    });
    var seatOpts = Object.keys(groups).map(function (g) {
      return '<optgroup label="' + esc(g) + '">' + groups[g].map(function (s) {
        return '<option value="' + esc(s.seat_id) + '">' + esc(s.seat_id) + ' · ' + esc(s.parent_name) + ' · ' + esc(s.position) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    var mask = YC.modal('发布座位评价',
      '<div class="yc-form">' +
      '<div class="yc-field"><label>评价座位</label><select data-seat><option value="">请选择座位</option>' + seatOpts + '</select></div>' +
      RATE_ROWS.map(function (r) {
        return '<div class="yc-field"><label>' + r[1] + '</label><div class="p06-rate-row" data-rate="' + r[0] + '">' +
          '<span class="p06-stars">' + [1, 2, 3, 4, 5].map(function (v) {
            return '<button type="button" data-v="' + v + '" aria-label="' + r[1] + ' ' + v + ' 星">★</button>';
          }).join('') + '</span><span class="p06-rate-val" data-val>未评</span></div></div>';
      }).join('') +
      '<p class="p06-avg-line">平均 <strong data-avg>—</strong> 星（三项均分）</p>' +
      '<div class="yc-field"><label>文字评价（必填）</label><textarea data-text placeholder="插座是否够用、下午是否安静、灯光是否刺眼…写具体一点"></textarea></div>' +
      '<label class="p06-avoid-field"><input type="checkbox" data-avoid> 标记为避雷评价</label>' +
      '<p class="yc-hint" data-avoid-hint hidden>均分 ≤ 2 星，已默认标记为避雷评价，可手动取消。</p>' +
      '<p class="yc-hint">提交后保存为我的评价，并同步发布一条「环境评价」帖到信息流。</p>' +
      '<p class="yc-error-text" data-err hidden></p></div>',
      function (m) {
        var seatId = m.querySelector('[data-seat]').value;
        if (!seatId) return modalErr(m, '请选择要评价的座位。');
        if (!ratings.facility || !ratings.quiet || !ratings.light) return modalErr(m, '请完成设施、安静度、照明三项星级打分。');
        var text = m.querySelector('[data-text]').value.trim();
        if (!text) return modalErr(m, '请填写文字评价。');
        var seat = YC.getSeat(seatId);
        var avg = Math.round((ratings.facility + ratings.quiet + ratings.light) / 3 * 10) / 10;
        var avoid = m.querySelector('[data-avoid]').checked;
        var content = '设施 ' + ratings.facility + ' 星 · 安静度 ' + ratings.quiet + ' 星 · 照明 ' + ratings.light + ' 星（平均 ' + avg + ' 星）\n' + text +
          (avoid ? '\n【避雷评价】体验不佳，选择前请留意。' : '');
        var p = YC.addPost({
          title: seatId + ' 环境评价', type: '环境评价', author: me(), likes: 0, comments: [],
          content: content, space: seat ? seat.space_name : '',
          score: { facility: ratings.facility, quiet: ratings.quiet, light: ratings.light },
          avoid: avoid, photos: 0
        });
        var list = reviews();
        list.unshift({
          id: 'PJ' + Date.now(), postId: p.id, seat: seatId, space: seat ? seat.space_name : '',
          facility: ratings.facility, quiet: ratings.quiet, light: ratings.light,
          avg: avg, text: text, avoid: avoid, at: nowStr()
        });
        YC.write(K_REVIEWS, list);
        state.filter = '全部'; state.scope = 'all'; state.sort = 'new'; state.openId = '';
        render(true);
        YC.toast('评价已发布，并同步为环境评价帖', 'success');
        scrollToPost(p.id);
      });

    function paint(preRow, preV) {
      RATE_ROWS.forEach(function (r) {
        var row = mask.querySelector('[data-rate="' + r[0] + '"]');
        Array.prototype.forEach.call(row.querySelectorAll('[data-v]'), function (b) {
          var v = parseInt(b.dataset.v, 10);
          b.classList.toggle('is-on', v <= ratings[r[0]]);
          b.classList.toggle('is-pre', preRow === r[0] && v <= preV && v > ratings[r[0]]);
        });
        row.querySelector('[data-val]').textContent = ratings[r[0]] ? ratings[r[0]] + ' / 5' : '未评';
      });
      var done = ratings.facility && ratings.quiet && ratings.light;
      var avg = done ? Math.round((ratings.facility + ratings.quiet + ratings.light) / 3 * 10) / 10 : 0;
      mask.querySelector('[data-avg]').textContent = done ? avg : '—';
      var hint = mask.querySelector('[data-avoid-hint]');
      if (done && avg <= 2) {
        mask.querySelector('[data-avoid]').checked = true;
        hint.hidden = false;
      } else {
        hint.hidden = true;
      }
    }
    mask.addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]');
      if (!b) return;
      var row = b.closest('[data-rate]');
      ratings[row.dataset.rate] = parseInt(b.dataset.v, 10);
      paint();
    });
    mask.addEventListener('mouseover', function (e) {
      var b = e.target.closest('[data-v]');
      if (!b) return;
      paint(b.closest('[data-rate]').dataset.rate, parseInt(b.dataset.v, 10));
    });
    mask.addEventListener('mouseout', function (e) {
      if (e.target.closest('[data-v]')) paint();
    });
    paint();
  }

  /* ---------- 事件绑定（一次性，全部委托） ---------- */
  chipsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat]');
    if (!b) return;
    state.filter = b.dataset.cat;
    state.scope = 'all';
    render(true);
  });
  if (mineActsEl) mineActsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-mine]');
    if (!b) return;
    var activating = state.scope !== b.dataset.mine;
    state.scope = activating ? b.dataset.mine : 'all';
    state.filter = '全部';
    render(true);
    if (activating && feedEl) feedEl.scrollIntoView({ behavior: smooth(), block: 'start' });
  });
  sortEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sort]');
    if (!b) return;
    state.sort = b.dataset.sort;
    render(true);
  });
  listEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.dataset.act;
    if (act === 'newpost') { openPostModal(); return; }
    if (act === 'reset') { state.scope = 'all'; state.filter = '全部'; render(true); return; }
    var card = b.closest('.p06-post');
    if (!card) return;
    var id = card.dataset.id;
    if (act === 'like') {
      toggleLike(id);
      state.popId = id;
      render(false);
    } else if (act === 'fav') {
      var on = toggleFav(id);
      render(false);
      YC.toast(on ? '已收藏，可在「我收藏的」中查看' : '已取消收藏', on ? 'success' : undefined);
    } else if (act === 'photo') {
      var post = findPost(id);
      var idx = parseInt(b.dataset.idx, 10) || 0;
      if (post && Array.isArray(post.photoList) && post.photoList[idx]) {
        var lb = YC.modal('帖子图片 ' + (idx + 1) + ' / ' + post.photoList.length,
          '<div class="p06-photo-view"><img src="' + esc(post.photoList[idx]) + '" alt="帖子图片预览"></div>' +
          '<p class="p06-photo-tip">点击空白处关闭</p>');
        var lbActs = lb.querySelector('.yc-modal-actions');
        if (lbActs) lbActs.remove();
      }
    } else if (act === 'expand') {
      state.expanded[id] = !state.expanded[id];
      render(false);
    } else if (act === 'open') {
      state.openId = (state.openId === id) ? '' : id;
      state.replyTo = null;
      render(false);
      if (state.openId) commentsEl.scrollIntoView({ behavior: smooth(), block: 'nearest' });
    }
  });
  commentsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.dataset.act;
    if (act === 'close') {
      state.openId = ''; state.replyTo = null;
      render(false);
    } else if (act === 'reply') {
      state.replyTo = b.dataset.author;
      render(false);
      focusCommentBox();
    } else if (act === 'cancel-reply') {
      state.replyTo = null;
      render(false);
      focusCommentBox();
    } else if (act === 'clike') {
      var map = cLikes();
      var key = state.openId + ':' + b.dataset.idx;
      if (map[key]) delete map[key]; else map[key] = true;
      YC.write(K_CLIKES, map);
      render(false);
    }
  });
  commentsEl.addEventListener('input', function (e) {
    if (e.target.matches('[data-ctext]')) state.draftText = e.target.value;
    if (e.target.matches('[data-cname]')) state.draftName = e.target.value;
  });
  commentsEl.addEventListener('submit', function (e) {
    if (!e.target.matches('[data-cform]')) return;
    e.preventDefault();
    var p = findPost(state.openId);
    if (!p) return;
    var text = e.target.querySelector('[data-ctext]').value.trim();
    var err = e.target.querySelector('[data-cerr]');
    if (!text) { err.textContent = '请填写评论内容后再发布。'; err.hidden = false; return; }
    var name = e.target.querySelector('[data-cname]').value.trim() || '匿名同学';
    var store = commentStore();
    var list = store[p.id] || [];
    list.push({ author: name, text: text, at: nowStr(), replyTo: state.replyTo || null, likes: 0 });
    store[p.id] = list;
    YC.write(K_COMMENTS, store);
    state.replyTo = null;
    state.draftText = '';
    state.draftName = name;
    render(false);
    YC.toast('评论已发布', 'success');
    focusCommentBox();
  });
  document.getElementById('p06-new-post').addEventListener('click', openPostModal);
  document.getElementById('p06-new-review').addEventListener('click', openReviewModal);
  revListEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-goto]');
    if (!b || !b.dataset.goto) return;
    state.filter = '环境评价';
    state.scope = 'all';
    state.openId = b.dataset.goto;
    render(true);
    scrollToPost(b.dataset.goto);
  });

  /* ---------- 启动 ---------- */
  if (state.openId && !findPost(state.openId)) state.openId = '';
  render(true);
  if (state.openId) scrollToPost(state.openId);
})();