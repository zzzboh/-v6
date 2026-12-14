# 云窗自习 · 作业4 代码规范（冻结版）

> 本文件是全组代码的共同语言。**任何改动须由吴迪统一修改并通知全组。**
> 版本：v1.0　冻结日期：2026-12-11

---

## 0. 一句话原则

**每个人只写自己的页面文件和自己的 `pXX.css` / `pXX.js`，公共文件一律不要动。**
需要改公共样式时，在自己的 `pXX.css` 里用更高优先级覆盖，并把需求告诉吴迪。

---

## 1. 文件与编号

| 对象 | 规则 | 示例 |
|---|---|---|
| 首页 | 固定 `index.html`，P01 | 根目录 `index.html` |
| 页面文件 | P编号转小写、保留连字符，放 `pages/` | `P02-01` → `pages/p02-01.html` |
| 页面标识 | `<body data-page="P02-01" data-base="../">` | 首页是 `data-page="P01" data-base="./"` |
| 区块容器 | `data-block="P02-02-01"`，值必须取自作业3《区块编号》表的66个编号 | `<section data-block="P03-03">…</section>` |
| 私有样式 | `css/pages/pXX.css`，类名统一 `yc-` 前缀 | `p02.css`、`p05.css` |
| 私有脚本 | `js/pages/pXX.js` | 二级页共用一级页的私有文件（如 p05-01.html 引 p05.css / p05.js） |
| 公共文件 | `css/tokens.css` `base.css` `layout.css` `components.css`、`js/core.js` `data.js` | **仅吴迪可改** |
| 数据文件 | `data/*.json` 为权威源，`*.data.js` 为运行副本；两者内容必须一致 | `seats.json` ↔ `seats.data.js` |
| URL参数 | 一律小写 | `?space=` `?seat=` `?id=` `?tab=` `?role=` `?from=` `?state=` |

---

## 2. 页面清单与负责人

| 文件 | P编号 | 页面 | 负责人 |
|---|---|---|---|
| `index.html` | P01 | 首页 | 吴迪 |
| `pages/p02.html` | P02 | 空间查询与预约 | 刘珣 |
| `pages/p02-01.html` | P02-01 | 数字地图展示 | 刘珣 |
| `pages/p02-02.html` | P02-02 | 空间与设施详情 | 刘珣 |
| `pages/p02-03.html` | P02-03 | 预约登记与确认 | 刘珣 |
| `pages/p03.html` | P03 | 座位使用管理（一页两态） | 刘珣 |
| `pages/p04.html` | P04 | 消息与服务 | 孙俊雯 |
| `pages/p04-01.html` | P04-01 | 消息中心 | 孙俊雯 |
| `pages/p04-02.html` | P04-02 | 遗留物品服务 | 孙俊雯 |
| `pages/p05.html` | P05 | 个人中心 | 孙俊雯 |
| `pages/p05-01.html` | P05-01 | 账号与系统 | 孙俊雯 |
| `pages/p05-02.html` | P05-02 | 信用与记录 | 孙俊雯 |
| `pages/p05-03.html` | P05-03 | 星标与偏好设置 | 孙俊雯 |
| `pages/p06.html` | P06 | 自习社区 | 张斓馨 |
| `pages/p07.html` | P07 | 志愿者工作台 | 翟嘉怡 |
| `pages/p07-01.html` | P07-01 | 任务与请求 | 翟嘉怡 |
| `pages/p07-02.html` | P07-02 | 个人管理中心 | 翟嘉怡 |

共 17 个 HTML，对应作业3的 18 张线框图——P03 有「已签到/未签到」两张线框图，但作业3明确"同页状态切换不另计页面"，故用一个 HTML + `?state=signed|unsigned` 两态实现。报告中须说明这一点。

---

## 3. 页面骨架（模板已生成，照抄即可）

```html
<head>
  <script>/* 防闪烁：先定主题，勿删 */</script>
  <link rel="stylesheet" href="../css/tokens.css">
  <link rel="stylesheet" href="../css/base.css">
  <link rel="stylesheet" href="../css/layout.css">
  <link rel="stylesheet" href="../css/components.css">
  <link rel="stylesheet" href="../css/pages/pXX.css">   <!-- 自己的 -->
</head>
<body data-page="P02-01" data-base="../">
  <div id="site-header"></div>       <!-- core.js 自动注入导航 -->
  <main class="yc-main yc-container">
    <section data-block="P02-01-01">…</section>   <!-- 区块编号不许改 -->
  </main>
  <div id="site-footer"></div>       <!-- core.js 自动注入页脚 -->
  <script src="../data/*.data.js"></script>  <!-- 需要的 -->
  <script src="../js/core.js"></script>
  <script src="../js/data.js"></script>
  <script src="../js/pages/pXX.js"></script>     <!-- 自己的 -->
</body>
```

**不要**自己写导航和页脚 HTML——它们由 `js/core.js` 统一注入，改一处全站生效。
**不要**用 `<base>` 标签——路径一律用 `data-base` 拼接，页内跳转用 JS `scrollIntoView()`。

---

## 4. 公共组件怎么用（直接调用，不要重写）

```js
YC.tag(status)                 // 状态标签，仅接受：空闲/已预约/使用中/临时保留/暂停使用
YC.toast(msg, 'success')       // 轻提示，type 可为 success/warning/error
YC.modal(title, html, onOk)    // 模态框，onOk 返回 false 则不关闭
YC.countdown(el, 1800, cb)     // 倒计时（秒），到点执行 cb
YC.param('seat')               // 读 URL 参数
YC.pageHref('p03.html')        // 生成跨目录正确的页面链接
YC.asset('assets/xxx.png')     // 生成跨目录正确的资源链接
YC.requireLogin()              // 未登录时提示并跳登录页
```

数据封装：

```js
YC.getSeats()          // 座位数组（已叠加本标签页的状态覆盖）
YC.getSeat('J1A-R1-01')
YC.setSeatStatus(id, '已预约')   // 仅接受5种标准状态
YC.countBySpace('KJ-J01')        // {total, free, rate, level}
YC.getSpaces() / YC.getSpace(code)
YC.getStars() / YC.toggleStar(id)
YC.book(seatId, start, end) / YC.currentBooking()
YC.checkin(id) / YC.temporaryLeave(30) / YC.returnConfirm() / YC.endUse()
YC.getCredits() / YC.addCredit(delta, reason)
YC.getTickets() / YC.addTicket(obj)
YC.getPosts() / YC.addPost(obj)
YC.getTasks()
YC.markNoticeRead(id)
```

---

## 5. 术语红线（会被自动检查脚本扫）

| 不要写 | 必须写 |
|---|---|
| 暂离、出去一下 | 临时离座 |
| 霸座、占坑、物品占座 | 异常占座 |
| 签退、退座 | 结束使用（**例外**：区块编号 `P03-04` 官方名含"签退"，编号不可改，但界面按钮文案用"结束使用"） |
| 空位、空座 | 空闲 |
| 收藏空间、常用空间 | 星标空间 |
| 信用分、信誉分 | 信用积分 |
| 论坛、圈子 | 自习社区 |
| 差评、太吵了 | 避雷评价 |

座位状态只有 5 种：**空闲 / 已预约 / 使用中 / 临时保留 / 暂停使用**。
「已释放」只能出现在流程提示文案里，不能作为状态标签。

---

## 6. 双主题要求

- 所有颜色必须用 `var(--yc-*)` 变量，不要写死十六进制色值（除非在 tokens.css 里定义）。
- 字体用 `var(--yc-font)`（宋体/华文中宋），UI 数字用 `var(--yc-font-ui)`。
- 浅色＝国画清雅；深色＝银河自习室，深色下座位"空闲"点有星系闪烁效果。
- 功能色克制：成功/警告/错误/信息四种，不要拿状态色当装饰色。

---

## 7. Git 协作

- 仓库：`git@github.com:Ncy-bird/exploration-of-study-spaces.git`，本地 `C:\Users\Wudi1\Desktop\Github\exploration-of-study-spaces`
- 分支：吴 `main`；刘 `dev/p23`；孙 `dev/p45`；张 `dev/p06`；翟 `dev/p07`
- 提交信息格式：`P02 完成数字地图色块图`
- 不会用 Git 的成员：把 `draft/<你的名字>/` 目录发给吴，由吴合并。

---

## 8. 交付前自检（吴会跑 tools/check.py）

1. 所有 `data-block` 值 ∈ 66 个官方编号
2. 所有 `<a href>` 目标文件存在、参数属于白名单、无空链 `href="#"`
3. 无 30 条变体词残留
4. 状态标签入参只有 5 种枚举
5. 7 个关键页 × 浅/深双主题截图抽查
6. 三条角色路径全部点通
7. 断网双击 `index.html` 能正常显示（验证 `.data.js` 生效）
