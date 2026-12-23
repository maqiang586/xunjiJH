"""网络设备模拟器 · 组装脚本（Copyright (c) 2026 MQ）

把 engine/shell.html 里的占位符换成各模块，生成单文件 dist/网络设备模拟器.html：
  <!--@style 文件-->          → <style>文件内容</style>
  <!--@frag 目录 | 标题-->     → 目录下按编号排序的片段拼进同一个作用域（片段之间可直接互相引用）
  <!--@mod 文件 | 标题-->      → 独立模块，一个 <script>

改哪块就改哪个文件，然后运行：python3 build.py
回归测试：cd test && node run.js && node scenes.js
（test/ref.html 是用原版引擎生成的对照版：NETSIM_REF=1 python3 build_ref.py test/ref.html）
"""
import glob, re, sys, os

OUT = sys.argv[1] if len(sys.argv) > 1 else 'dist/网络设备模拟器.html'
s = open('engine/shell.html', encoding='utf8').read()


def read(path):
    return open(path, encoding='utf8').read()


def style(m):
    return '<style>\n%s</style>\n' % read(m.group(1).strip())


def frag(m):
    folder, title = [x.strip() for x in m.group(1).split('|', 1)]
    parts = [read(f) for f in sorted(glob.glob(folder + '/*.js'))]
    return "<script>\n/* ===== %s（%s/*.js） ===== */\n(function (global) {\n  'use strict';\n\n%s\n})(window);\n</script>\n" % (title, folder, '\n'.join(parts))


def mod(m):
    path, title = [x.strip() for x in m.group(1).split('|', 1)]
    if not os.path.exists(path):
        print('跳过（文件不在）：' + path)
        return ''
    return '<script>\n/* ===== %s（%s） · Copyright (c) 2026 MQ ===== */\n%s\n</script>\n' % (title, path, read(path))


s = re.sub(r'<!--@style (.+?)-->\n', style, s)
s = re.sub(r'<!--@frag (.+?)-->\n', frag, s)
s = re.sub(r'<!--@mod (.+?)-->\n', mod, s)
assert '<!--@' not in s

os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
open(OUT, 'w', encoding='utf8').write(s)
print('ok', OUT, len(s.encode('utf8')))
