#!/bin/bash
# NEX_PRETEST · 一键跑集成前对照测试（小哈 2026-12-29）
# 用法：bash nex_pretest/run_all.sh <集成后的 网络设备模拟器.html> [基线 82c68a8 的 网络设备模拟器.html] [输出目录]
# 依赖：node + jsdom（NODE_PATH 或仓库根 node_modules）；python3 + playwright（含 chromium）。
# 退出码：0 = 没有新失败（已知差异不算）；1 = 有新失败；2 = 运行出错。
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
T="${1:?请给集成后的 html}"; B="${2:-}"; O="${3:-$HERE/out}"
mkdir -p "$O"; rc=0
echo "== crc（集成页）";  node "$HERE/crc/crc_compare.js" "$T" --out "$O" --repeat 2 --name crc_report || rc=$?
if [ -n "$B" ]; then echo "== crc（基线页）"; node "$HERE/crc/crc_compare.js" "$B" --out "$O" --repeat 1 --name crc_report_base || true; fi
echo "== IPsec 取证（提议依据，不计通过/失败）"; node "$HERE/ipsec/ipsec_evidence.js" "$T" --out "$O" --name ipsec_evidence || true
[ -n "$B" ] && node "$HERE/ipsec/ipsec_evidence.js" "$B" --out "$O" --name ipsec_evidence_base >/dev/null || true
echo "== 启动页 / 诊断 / 顶栏"
if [ -n "$B" ]; then python3 "$HERE/ui/ui_compare.py" "$T" --base "$B" --out "$O" --repeat 2 || { r=$?; [ $rc -eq 0 ] && rc=$r; }
else python3 "$HERE/ui/ui_compare.py" "$T" --out "$O" --repeat 2 || { r=$?; [ $rc -eq 0 ] && rc=$r; }; fi
python3 "$HERE/lib/merge.py" "$O" && echo "汇总：$O/SUMMARY.md"
exit $rc
