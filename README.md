# 云窗自习 · 作业4 源代码说明

> 第9小组 · 信息架构设计与实践课程大作业（四）
> 静态网站实现与部署：P01—P07 共 17 个 HTML 页面、双主题、模拟数据交互

---

## 1. 项目简介与实现范围

"云窗自习"是面向在校学生的校园自习空间综合管理与预约平台。本仓库实现作业4要求的**静态前端原型**：不依赖后端与数据库，用本地 JSON 数据和浏览器存储模拟全部业务流程。

实现范围：
- 5 大功能模块：首页看板、空间查询与预约、座位使用管理、消息服务与异常协助、个人信息管理，另有自习社区与志愿者工作台
- 17 个 HTML 页面，对应作业3的 18 张线框图（P03 一页两态）
- 双主题：浅色"国画清雅" / 深色"银河自习室"，可手动切换或跟随系统
- 可模拟的完整闭环：选座 → 预约 → 签到 → 临时离座 → 结束使用 → 信用复盘

## 2. 运行环境与启动

**方式 A（最简单）**：直接双击根目录 `index.html`，用 Chrome 或 Edge 打开即可。

**方式 B（本地服务器）**：
```bash
cd 本仓库根目录
python -m http.server 8000
# 浏览器访问 http://localhost:8000
```

> **为什么有两份数据文件？** 浏览器在 `file://` 协议下用 `fetch()` 读取 JSON 会被 CORS 策略拦截。因此每个 `data/*.json` 都有一个同内容的 `data/*.data.js`（形如 `window.YC_DATA.seats = [...]`），页面用 `<script>` 标签加载它。JSON 是权威源，`.data.js` 是运行副本——这样双击首页就能演示，部署到开发舱也不受影响。

## 3. 目录结构

```
exploration-of-study-spaces/
├─ index.html            P01 首页（吴迪）
├─ README.md             本文件
├─ CONVENTIONS.md        代码规范冻结版（全组必读）
├─ css/
│  ├─ tokens.css         双主题设计变量（公共，吴迪维护）
│  ├─ base.css           重置、字体、排版（公共，吴迪维护）
│  ├─ layout.css         导航/页脚/栅格/分栏（公共，吴迪维护）
│  ├─ components.css     按钮/状态标签/表单/模态/轮播（公共，吴迪维护）
│  └─ pages/             各页私有样式（p01~p07.css）
├─ js/
│  ├─ core.js            导航页脚注入、主题切换、公共组件（公共，吴迪维护）
│  ├─ data.js            数据读写与状态封装（公共，吴迪主笔）
│  └─ pages/             各页私有脚本（p01~p07.js）
├─ data/                 静态数据与 .data.js 运行副本
│  ├─ spaces.json        13 栋楼宇总表（源自 CW-KJ-001）
│  ├─ seats.json         148 个座位（源自 CW-KJ-003/005/007/012）
│  ├─ notices.json       6 条公告（源自 CW-GG-001~006）
│  ├─ posts.json         社区帖子（源自 CW-SQ-001~004）
│  ├─ tasks.json         志愿者任务与报修工单（源自 CW-ZY-001~009）
│  └─ credits-rules.json 信用积分规则（源自 CW-GZ-007/008）
├─ assets/
│  ├─ logo-light.png     水墨标准版 Logo
│  ├─ logo-dark.png      暗色星空版 Logo
│  ├─ floor-j1.png       一教座位平面示意图（源自 CW-KJ-014）
│  ├─ floor-sun.png      新太阳学习区平面示意图（源自 CW-KJ-015）
│  └─ icons/             图标素材
├─ pages/                16 个二级/一级页面 HTML
└─ tools/                一致性检查脚本
```

## 4. 命名与编号规范

详见 `CONVENTIONS.md`。要点：
- 页面文件 = P 编号小写（`P02-01` → `pages/p02-01.html`）
- 每个页面 `<body data-page="P02-01" data-base="../">`
- 每个区块 `<section data-block="P02-02-01">`，编号取自作业3《区块编号》表
- 私有 CSS 类统一 `yc-` 前缀；**公共文件只有吴迪可改**

## 5. 页面清单

| 文件 | P编号 | 页面 | 负责人 | 主要功能 |
|---|---|---|---|---|
| index.html | P01 | 首页 | 吴迪 | 导航、燕园楼宇地图（玻璃搜索）、滚动公告、星标空间；localStorage 实时联动 |
| p02.html | P02 | 空间查询与预约 | 刘珣 | 模块入口、二级页卡片、预约提醒 |
| p02-01.html | P02-01 | 数字地图展示 | 刘珣 | 楼栋楼层切换、色块图、空闲概览 |
| p02-02.html | P02-02 | 空间与设施详情 | 刘珣 | 座位列表、状态标签、设施筛选 |
| p02-03.html | P02-03 | 预约登记与确认 | 刘珣 | 时段选择、信息确认、提交预约 |
| p03.html | P03 | 座位使用管理 | 刘珣 | 签到、临时离座倒计时、结束使用 |
| p04.html | P04 | 消息与服务 | 孙俊雯 | 未读提醒、二级页入口 |
| p04-01.html | P04-01 | 消息中心 | 孙俊雯 | 公告列表、意见反馈、使用指南 |
| p04-02.html | P04-02 | 遗留物品服务 | 孙俊雯 | 协助申请表单、处理进度 |
| p05.html | P05 | 个人中心 | 孙俊雯 | 信息摘要、入口卡片、快捷条 |
| p05-01.html | P05-01 | 账号与系统 | 孙俊雯 | 登录、资料、安全、身份切换 |
| p05-02.html | P05-02 | 信用与记录 | 孙俊雯 | 星级、加减分明细、申诉 |
| p05-03.html | P05-03 | 星标与偏好 | 孙俊雯 | 星标管理、主题、语言设置 |
| p06.html | P06 | 自习社区 | 张斓馨 | 帖子列表、发帖、评价、评论 |
| p07.html | P07 | 志愿者工作台 | 翟嘉怡 | 身份卡、入口、今日任务 |
| p07-01.html | P07-01 | 任务与请求 | 翟嘉怡 | 任务通知、请求列表、处置 |
| p07-02.html | P07-02 | 个人管理中心 | 翟嘉怡 | 巡检记录、交接、结束服务 |

首页交互（P01）：采用通栏铺满布局。左侧燕园楼宇地图上方为三行标题与玻璃搜索框，地图显示 11 栋楼宇，数字与三色状态由 `YC.countBySpace()` 实时计算；无座位数据的楼宇显示“暂无座位数据”，不伪造数字。玻璃搜索框本地过滤楼宇，回车唯一命中跳 `pages/p02-01.html?space=<code>`。右上公告纵向滚动并跳 `pages/p04-01.html?id=<id>`；右下星标面板按参考样式展示星标条目（浅色深青边框 / 深色白边框，底色跟随主题），点条目跳 `pages/p02-03.html?seat=<id>`。地图弹窗可改座位五态状态。**首页不提供任何星标增删入口**：星标的“设为 / 取消”全部留给 P05-03 个人中心，首页仍订阅 `YC.on('yc:data')` 即时重绘展示。座位状态写入 `localStorage`，首页及其他标签同步更新。布局为通栏铺满并留出上下呼吸空间；右侧公告与星标为半透明玻璃质感，左侧地图保持原样。

## 6. 公共组件使用说明

导航与页脚：每个页面放 `<div id="site-header"></div>` 和 `<div id="site-footer"></div>`，`js/core.js` 会自动注入。要让导航高亮某页，正确设置 `<body data-page="...">` 即可。

主题切换：`<head>` 中的防闪烁脚本先定主题；右上角 ◐ 按钮切换，写入 `localStorage.yc-theme`；未手动设置过则跟随系统 `prefers-color-scheme`。

组件函数：`YC.tag()` `YC.toast()` `YC.modal()` `YC.countdown()` `YC.param()` `YC.pageHref()` 等，详见 `CONVENTIONS.md` 第4节。数据函数 `YC.getSpaces()` `YC.countBySpace()` `YC.getSeat()` `YC.setSeatStatus()` `YC.getStars()` `YC.setStar()` `YC.getNotices()`；订阅数据变化用 `YC.on('yc:data', handler)`（同一浏览器其他标签写入也会触发）。其中 `YC.setStar()` / `YC.setStars()` / `YC.toggleStar()` 由 P05-03 个人中心负责调用；首页只读 `YC.getStars()` 做展示。

## 7. 数据文件字段说明

- `spaces.json`：`code` 空间编码（KJ-J01~J13）、`name`、`type`、`location`、`hours`、`capacity`、`note`。来源作业2内容对象 CW-KJ-001。
- `seats.json`：`space_code`、`space_name`、`parent_id/parent_name`（教室或区域）、`seat_id`（如 J1A-R1-01）、`row`、`row_index`、`position`、`type`、`facilities`、`status`。共 148 条，来源 CW-KJ-003/005/007/012。
- 其余数据文件与作业2内容编号的对应见表第3节。

## 8. 状态与存储说明

| 存储 | 键 | 用途 |
|---|---|---|
| localStorage | `yc-theme` | 主题偏好 |
| localStorage | `yc-user` | 登录用户与角色（student/volunteer/admin） |
| localStorage | `yc-stars` | 星标座位编号数组 |
| localStorage | `yc-bookings` | 预约记录 |
| localStorage | `yc-checkin` | 当前签到状态（含临时离座截止时间） |
| localStorage | `yc-credits` | 信用星级、积分与明细 |
| localStorage | `yc-tickets` / `yc-posts` / `yc-notices-read` / `yc-tasks` | 工单、发帖、公告已读、任务 |
| sessionStorage | `yc-seat-overrides` | 座位状态覆盖（同标签页跨页面保留，关标签清空） |

P03 状态机：`未签到 → 使用中 → 临时保留 → 使用中 → 结束使用`。临时离座默认 30 分钟（期末周按公告 CW-GG-005），超时自动恢复空闲并扣 1 星；正常结束使用加 1 星。

## 9. URL 参数与跳转约定

参数一律小写：`?space=楼宇code`、`?seat=座位号`、`?id=内容对象编号`、`?tab=页内标签`、`?role=volunteer|admin`、`?from=来源页`、`?state=signed|unsigned`。

主干路径：
- 自习者：`index.html` → `p02-01.html?space=KJ-J01` → `p02-02.html?seat=...` → `p02-03.html?seat=...` → `p03.html?seat=...` → `p05-02.html`
- 志愿者：`p05-01.html?role=volunteer` → `p07.html` → `p07-01.html` → `p07-02.html`
- 管理者：复用 P04-01/P04-02/P05-02/P07 区块 + `?role=admin`，不设独立页面（作业3原口径）

## 10. 已知限制与未完成项

- 无后端、无数据库：登录、预约、签到、工单等均为前端模拟，刷新后部分状态依赖浏览器存储。
- 管理者无独立页面，以角色参数视图复用现有区块。
- 座位平面图只有一教与新太阳两张，其余楼宇在数字地图页用 CSS 色块示意，未伪造底图。
- 线上真实校园数据未接入，全部为课程演示用模拟数据。

## 11. 部署说明

| 环节 | 地址 | 负责人 |
|---|---|---|
| GitHub 仓库 | `git@github.com:Ncy-bird/exploration-of-study-spaces.git` | 吴迪建骨架，组长统筹 |
| 开发舱运行服务 | （待组长翟嘉怡填写） | 翟嘉怡 |
| 展廊作品链接 | （待组长翟嘉怡填写） | 翟嘉怡 |

三处地址须保持一致，由组长在提交前逐一打开核对。

## 12. 成员分工与公共文件 owner

| 成员 | 负责 | 私有文件 |
|---|---|---|
| 吴迪 | 首页、公共框架、双主题、代码规范、整合与 README | `index.html`、`css/pages/p01.css`、`js/pages/p01.js`；**所有公共文件 owner** |
| 刘珣 | P02 空间查询与预约、P03 座位使用管理 | `p02*.html`、`p03.html`、`css/pages/p02.css`、`p03.css` 等 |
| 孙俊雯 | P04 消息服务、P05 个人中心 | `p04*.html`、`p05*.html`、`css/pages/p04.css`、`p05.css` 等 |
| 张斓馨 | P06 自习社区、内容资源与素材 | `p06.html`、`css/pages/p06.css`、`js/pages/p06.js`、`assets/` |
| 翟嘉怡 | 组长、P07 志愿者工作台、部署与展廊 | `p07*.html`、`css/pages/p07.css`、`js/pages/p07.js` |

## 13. 版本包说明（releases/）

仓库 `releases/` 下保留三个可直接双击打开的完整站点压缩包，均无需后端：

| 文件 | 用途 | 校验 md5 |
|---|---|---|
| `releases/云窗自习全网站v4.zip` | **首页整合前的历史快照**：组员 P02–P07 页面与开场动画已齐、含新增帖子 `CW-SQ-005`，但首页仍是旧版，不含燕园楼宇地图素材（`map-v2.jpg` / `frame.png`）与三项体验修复。用于版本对比留档。 | `cd59541255c6b7ff3e9ed24644101e19` |
| `releases/云窗自习全网站v5-更新首页版.zip` | **面包屑加入前的快照**：整合了地图 + 公告 + 星标首页，含精准热区、logo 回放推窗动画、全站淡入上浮三项修复；单层 `云窗自习全网站v5/` 顶层目录。 | `46b286259f1b9296b79b590a3d6594aa` |
| `releases/云窗自习全网站v6-面包屑导航版.zip` | **最终版（含面包屑导航）**：在 v5 基础上为 16 个子页新增三级面包屑「首页 › 栏目 › 当前页」，前两级可点击返回，首页不显示；其余内容与 v5 一致。单层 `云窗自习全网站v6/` 顶层目录，解压后双击 `index.html` 即可。 | 见下方说明¹ |

¹ **v6 的 md5 无法写进本表**：本表本身就在 v6 压缩包内，一旦把 v6 的 md5 写进 README，压缩包内容即改变、md5 也随之改变，形成自我引用。v4 / v5 是历史快照，不受影响，故照常列出。校验 v6 请在仓库根目录执行：

```bash
md5sum releases/云窗自习全网站v6-面包屑导航版.zip
```

解压后可比对 `云窗自习全网站v6/js/core.js` 中是否含 `renderBreadcrumb`、`css/layout.css` 中是否含 `.yc-breadcrumb`，两项都在即为正确版本。
组员请以 **v6** 为准；v5 为面包屑加入前的快照，v4 为首页整合前的快照，均仅供回溯。压缩包的 `index.html` 需**先解压再打开**，直接在压缩包虚拟路径里双击会加载不到 `css/`、`js/`、`data/`、`assets/`。

面包屑导航实现说明：注入逻辑在 `js/core.js` 的 `PAGE_META`（页面层级映射）与 `renderBreadcrumb()`（首页 `P01` 直接跳过，其余页面插入 `<nav class="yc-breadcrumb">` 到 `.yc-main` 首位），样式在 `css/layout.css` 的 `.yc-breadcrumb` 系列规则，随主题变量自适应浅色 / 深色，无需逐页改动 HTML。
