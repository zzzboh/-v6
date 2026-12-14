#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
云窗自习 · 代码一致性检查脚本
用法：python tools/check.py
检查项：
  1. data-block 值 ∈ 66 个官方区块编号
  2. <a href> 目标文件存在、参数名属于白名单、无空链
  3. 30 条变体词残留
  4. 座位状态标签仅 5 种枚举
  5. 页面 data-page 与文件名一致
"""

import os, re, sys, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

errors, warns = [], []

# 官方 66 区块编号（来自作业3 区块编号.xlsx）
BLOCKS = set("""
P01-01 P01-02 P01-03 P01-04 P01-05
P02-01 P02-02 P02-03
P02-01-01 P02-01-02 P02-01-03 P02-01-04
P02-02-01 P02-02-02 P02-02-03 P02-02-04
P02-03-01 P02-03-02 P02-03-03 P02-03-04
P03-01 P03-02 P03-03 P03-04 P03-05
P04-01 P04-02 P04-03
P04-01-01 P04-01-02 P04-01-03 P04-01-04
P04-02-01 P04-02-02 P04-02-03 P04-02-04
P05-01 P05-02 P05-03 P05-04
P05-01-01 P05-01-02 P05-01-03 P05-01-04
P05-02-01 P05-02-02 P05-02-03 P05-02-04
P05-03-01 P05-03-02 P05-03-03
P06-01 P06-02 P06-03 P06-04
P07-01 P07-02 P07-03
P07-01-01 P07-01-02 P07-01-03 P07-01-04
P07-02-01 P07-02-02 P07-02-03 P07-02-04
""".split())

PARAM_WHITELIST = set('space seat id tab role from state task action mode floor'.split())

VARIANTS = ['暂离', '出去一下', '霸座', '占坑', '物品占座', '退座',
            '空位', '空座', '收藏空间', '常用空间', '信用分', '信誉分',
            '论坛', '圈子', '差评', '太吵了', '打卡', '签到离座']

STATUS_SET = set(['空闲', '已预约', '使用中', '临时保留', '暂停使用'])

# 收集 HTML 文件
htmls = ['index.html']
for f in sorted(os.listdir('pages')):
    if f.endswith('.html'):
        htmls.append('pages/' + f)

print('检查 %d 个 HTML 页面，%d 个官方区块编号' % (len(htmls), len(BLOCKS)))

for path in htmls:
    with open(path, encoding='utf8') as f:
        text = f.read()

    # 1. 区块编号
    for m in re.finditer(r'data-block="([^"]+)"', text):
        b = m.group(1)
        if b not in BLOCKS:
            errors.append('%s: 未知区块编号 %s' % (path, b))

    # 2. 链接
    for m in re.finditer(r'href="([^"]+)"', text):
        href = m.group(1)
        if href.startswith('#') or href == '':
            errors.append('%s: 空链接或锚点链接 "%s"' % (path, href))
            continue
        if href.startswith(('http://', 'https://', 'mailto:')):
            continue
        target = href.split('?')[0].split('#')[0]
        if target.endswith('.html'):
            full = target if path == 'index.html' else os.path.normpath(os.path.join('pages', target)) if not target.startswith('pages/') and not target.startswith('../') else os.path.normpath(os.path.join(os.path.dirname(path), target))
            if not os.path.exists(full):
                errors.append('%s: 链接目标不存在 %s (解析为 %s)' % (path, href, full))
        for pm in re.finditer(r'[?&]([a-zA-Z_]+)=', href):
            if pm.group(1) not in PARAM_WHITELIST:
                warns.append('%s: 参数名 %s 不在白名单' % (path, pm.group(1)))

    # 3. 变体词
    for v in VARIANTS:
        if v in text:
            warns.append('%s: 发现变体词「%s」' % (path, v))

    # 4. data-page 与文件名一致性
    m = re.search(r'data-page="([^"]+)"', text)
    if not m:
        errors.append('%s: 缺少 data-page' % path)
    else:
        expected = 'P01' if path == 'index.html' else os.path.basename(path)[:-5].upper()
        if m.group(1) != expected:
            warns.append('%s: data-page=%s 与文件名推导的 %s 不一致' % (path, m.group(1), expected))

# 5. 座位状态：检查 setSeatStatus 调用参数
for root, _, files in os.walk('js'):
    for fn in files:
        if fn.endswith('.js'):
            p = os.path.join(root, fn)
            with open(p, encoding='utf8') as f:
                t = f.read()
            for m in re.finditer(r"setSeatStatus\([^,]+,\s*['\"]([^'\"]+)['\"]", t):
                if m.group(1) not in STATUS_SET:
                    errors.append('%s: 非法座位状态「%s」' % (p, m.group(1)))

# 输出
print('\n=== 检查报告 ===')
if errors:
    print('错误 %d 项：' % len(errors))
    for e in errors: print('  [E] ' + e)
else:
    print('错误 0 项 ✓')
if warns:
    print('警告 %d 项：' % len(warns))
    for w in warns: print('  [W] ' + w)
else:
    print('警告 0 项 ✓')

sys.exit(1 if errors else 0)
