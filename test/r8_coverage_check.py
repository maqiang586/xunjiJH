#!/usr/bin/env python3
"""Validate the R8 traceability map against the simulator command-gap inventory."""
from __future__ import annotations

import collections
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAP_PATH = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "test/cmd_gap.json"
MAP_PATH = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else ROOT / "test/r8_coverage.json"


def load(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def die(message: str) -> None:
    print(f"FAIL: {message}", file=sys.stderr)
    raise SystemExit(1)


def expected_export_scope(row: dict) -> str:
    command = str(row.get("命令", "")).strip().lower()
    if row.get("分类") == "查看/维护" or command.startswith(("display ", "show ", "ping ", "traceroute ", "tracert ")):
        return "not_applicable"
    return "configuration_export"


gap = load(GAP_PATH)
coverage = load(MAP_PATH)
if not isinstance(gap, list):
    die("cmd_gap.json 顶层必须为数组")

samples = coverage.get("command_samples")
categories = coverage.get("category_coverage")
suites = coverage.get("test_suites")
if not isinstance(samples, list) or not isinstance(categories, list) or not isinstance(suites, list):
    die("覆盖清单缺少 command_samples / category_coverage / test_suites 数组")
if len(samples) != len(gap):
    die(f"命令样本数量不一致：源 {len(gap)}，清单 {len(samples)}")

cat_by_name = {c.get("category"): c for c in categories}
if len(cat_by_name) != len(categories):
    die("类别清单存在重复类别")
source_cat_counts = collections.Counter(r.get("分类", "") for r in gap)
if set(cat_by_name) != set(source_cat_counts):
    die(f"类别映射集合不一致：源缺 {sorted(set(source_cat_counts)-set(cat_by_name))}；多 {sorted(set(cat_by_name)-set(source_cat_counts))}")
suite_ids = {s.get("id") for s in suites}
if len(suite_ids) != len(suites):
    die("测试场景 ID 重复")

field_pairs = {
    "vendor": "厂商",
    "device": "设备",
    "view": "视图",
    "command": "命令",
    "category": "分类",
    "cmd_gap_status": "状态",
    "precondition": "前置",
}
seen_ids = set()
source_vendor_counts = collections.defaultdict(collections.Counter)
source_export_counts = collections.Counter()
source_nonexport_counts = collections.Counter()
for i, (src, mapped) in enumerate(zip(gap, samples), start=1):
    expected_id = f"CG-{i:04d}"
    if mapped.get("sample_id") != expected_id or mapped.get("source_row") != i:
        die(f"第 {i} 行样本 ID / 序号错位")
    if expected_id in seen_ids:
        die(f"重复样本 ID：{expected_id}")
    seen_ids.add(expected_id)
    for dst, source in field_pairs.items():
        if mapped.get(dst) != src.get(source, ""):
            die(f"{expected_id} 字段不一致：{dst}")
    category = src.get("分类", "")
    cat = cat_by_name[category]
    source_vendor_counts[category][src.get("厂商", "")] += 1
    scope = expected_export_scope(src)
    if scope == "configuration_export":
        source_export_counts[category] += 1
        expected_refs = cat.get("scenario_refs")
        expected_status = cat.get("r8_status")
    else:
        source_nonexport_counts[category] += 1
        expected_refs = []
        expected_status = "not_applicable"
    if mapped.get("r8_scenario_refs") != expected_refs:
        die(f"{expected_id} 场景引用与导出范围不一致")
    if any(ref not in suite_ids for ref in mapped.get("r8_scenario_refs", [])):
        die(f"{expected_id} 引用了不存在的 R8 场景")
    if mapped.get("r8_export_scope") != scope:
        die(f"{expected_id} 导出范围标记错误")
    if mapped.get("r8_category_status") != expected_status:
        die(f"{expected_id} 覆盖状态与导出范围不一致")
    if mapped.get("exact_command_replay") != "not_assessed":
        die(f"{expected_id} 的命令级覆盖声明超出本清单证据")
    if mapped.get("hardware_verified") is not False:
        die(f"{expected_id} 不得标成真机验证")

for name, count in source_cat_counts.items():
    cat = cat_by_name[name]
    export_count = source_export_counts[name]
    not_export_count = source_nonexport_counts[name]
    if cat.get("sample_count") != count:
        die(f"类别 {name} 样本计数不一致")
    if cat.get("exportable_sample_count") != export_count or cat.get("not_applicable_sample_count") != not_export_count:
        die(f"类别 {name} 的配置/查询样本分布不一致")
    if cat.get("vendor_counts") != dict(sorted(source_vendor_counts[name].items())):
        die(f"类别 {name} 厂商分布不一致")
    refs = cat.get("scenario_refs")
    if not isinstance(refs, list) or any(ref not in suite_ids for ref in refs):
        die(f"类别 {name} 的 R8 场景引用无效")
    expected_scope = "not_applicable" if not export_count else ("mixed" if not_export_count else "configuration_export")
    expected_status = "not_applicable" if not export_count else ("category_scenario_gap" if not refs else "category_scenario_only")
    if cat.get("export_scope") != expected_scope or cat.get("r8_status") != expected_status:
        die(f"类别 {name} 的覆盖状态与范围不一致")

hardware = coverage.get("hardware_evidence", {})
if hardware.get("status") != "none" or hardware.get("verified_devices") != []:
    die("真机证据边界标记错误")

status_counts = collections.Counter(r.get("状态", "") for r in gap)
nonexport_count = sum(source_nonexport_counts.values())
config_categories = [c for c in categories if c.get("exportable_sample_count", 0) > 0]
covered_categories = [c for c in config_categories if c.get("scenario_refs")]
missing_categories = [c for c in config_categories if not c.get("scenario_refs")]
needs_prereq = [s for s in samples if s.get("cmd_gap_status") == "支持（需先配前置）"]
unsupported = [s for s in samples if s.get("cmd_gap_status") == "不支持"]

print(f"R8 覆盖映射：PASS（{len(samples)}/{len(gap)} 条逐项映射；{len(categories)} 个类别无遗漏）")
print("命令样本状态：" + "；".join(f"{k} {v}" for k, v in sorted(status_counts.items())))
print(f"配置导出类别场景覆盖：{len(covered_categories)}/{len(config_categories)}；查询/维护类 {nonexport_count} 条不属于配置导出自检")
if missing_categories:
    print("R8 场景类别缺口：")
    for cat in missing_categories:
        missing_rows = [s for s in samples if s["category"] == cat["category"] and s["r8_export_scope"] == "configuration_export"]
        print(f"  {cat['category']}：{len(missing_rows)} 条 — " + "；".join(f"{s['sample_id']} {s['vendor']} {s['command']}" for s in missing_rows))
if needs_prereq:
    print("需先配前置后再验证的样本：" + "；".join(f"{s['sample_id']} {s['command']}" for s in needs_prereq))
if unsupported:
    print("模拟器标记不支持的样本：" + "；".join(f"{s['sample_id']} {s['command']}" for s in unsupported))
print("证据边界：本清单为模拟器样本与配置场景映射，不代表 743 条命令逐条重放或真机验证；本轮无真机证据。")
