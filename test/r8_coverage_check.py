#!/usr/bin/env python3
"""Validate the self-contained R8 traceability snapshot."""
from __future__ import annotations

import collections
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAP_PATH = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "test/r8_coverage.json"
EXPECTED_DIGEST = "fef11009c4662f18092e42cd55bfdfadc732ba7f9d25edbd968e50c6e0ca8cc7"
CANONICAL_FIELDS = [
    "sample_id", "source_row", "vendor", "device", "view", "command_kind",
    "category", "cmd_gap_status", "precondition",
]


def load(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def die(message: str) -> None:
    print(f"FAIL: {message}", file=sys.stderr)
    raise SystemExit(1)


def expected_export_scope(row: dict) -> str:
    if row.get("category") == "查看/维护" or row.get("command_kind") == "query":
        return "not_applicable"
    return "configuration_export"


coverage = load(MAP_PATH)
metadata_text = json.dumps(coverage, ensure_ascii=False)
if re.search(r"(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])", metadata_text):
    die("脱敏元数据中仍含 IPv4 地址字面量")
summary = coverage.get("inventory_summary", {})
digest_meta = coverage.get("inventory_digest", {})
samples = coverage.get("command_samples")
categories = coverage.get("category_coverage")
suites = coverage.get("test_suites")
if not isinstance(samples, list) or not isinstance(categories, list) or not isinstance(suites, list):
    die("覆盖清单缺少 command_samples / category_coverage / test_suites 数组")
if summary.get("sample_count") != len(samples) or len(samples) != 743:
    die(f"样本数应为 743，清单记录 {len(samples)}")
if digest_meta.get("algorithm") != "SHA-256" or digest_meta.get("canonical_fields") != CANONICAL_FIELDS:
    die("样本摘要算法或规范字段列表无效")
canonical = json.dumps(
    [{key: row.get(key) for key in CANONICAL_FIELDS} for row in samples],
    ensure_ascii=False,
    separators=(",", ":"),
).encode("utf-8")
digest = hashlib.sha256(canonical).hexdigest()
if digest != EXPECTED_DIGEST or digest != digest_meta.get("value"):
    die("内嵌命令样本摘要不匹配")

cat_by_name = {c.get("category"): c for c in categories}
if len(cat_by_name) != len(categories):
    die("类别清单存在重复类别")
suite_ids = {s.get("id") for s in suites}
if len(suite_ids) != len(suites):
    die("测试场景 ID 重复")
source_cat_counts = collections.Counter()
source_vendor_counts = collections.defaultdict(collections.Counter)
source_export_counts = collections.Counter()
source_nonexport_counts = collections.Counter()
status_counts = collections.Counter()
seen_ids = set()
for i, row in enumerate(samples, start=1):
    expected_id = f"CG-{i:04d}"
    if row.get("sample_id") != expected_id or row.get("source_row") != i:
        die(f"第 {i} 行样本 ID / 序号错位")
    if expected_id in seen_ids:
        die(f"重复样本 ID：{expected_id}")
    seen_ids.add(expected_id)
    if any(not isinstance(row.get(key), (str, int)) for key in CANONICAL_FIELDS):
        die(f"{expected_id} 的样本字段类型无效")
    if row.get("command") != "[redacted]" or row.get("command_kind") not in ("query", "configuration"):
        die(f"{expected_id} 的命令文本未脱敏或分类无效")
    if row.get("precondition") not in (None, "", "[details redacted]"):
        die(f"{expected_id} 的前置配置细节未脱敏")
    if row.get("sample_response") != "[response redacted]":
        die(f"{expected_id} 的设备响应未脱敏")
    if row.get("exact_command_replay") != "not_assessed":
        die(f"{expected_id} 的命令级覆盖声明超出本清单证据")
    if row.get("hardware_verified") is not False:
        die(f"{expected_id} 不得标成真机验证")
    category = row.get("category", "")
    if category not in cat_by_name:
        die(f"{expected_id} 引用了未知类别")
    cat = cat_by_name[category]
    source_cat_counts[category] += 1
    source_vendor_counts[category][row.get("vendor", "")] += 1
    status_counts[row.get("cmd_gap_status", "")] += 1
    scope = expected_export_scope(row)
    if scope == "configuration_export":
        source_export_counts[category] += 1
        expected_refs = cat.get("scenario_refs")
        expected_status = cat.get("r8_status")
    else:
        source_nonexport_counts[category] += 1
        expected_refs = []
        expected_status = "not_applicable"
    if row.get("r8_scenario_refs") != expected_refs:
        die(f"{expected_id} 场景引用与导出范围不一致")
    if any(ref not in suite_ids for ref in row.get("r8_scenario_refs", [])):
        die(f"{expected_id} 引用了不存在的 R8 场景")
    if row.get("r8_export_scope") != scope:
        die(f"{expected_id} 导出范围标记错误")
    if row.get("r8_category_status") != expected_status:
        die(f"{expected_id} 覆盖状态与导出范围不一致")

if len(cat_by_name) != summary.get("category_count"):
    die("类别总数与摘要不一致")
if dict(sorted(status_counts.items())) != summary.get("status_counts"):
    die("样本状态统计与摘要不一致")
if dict(sorted(collections.Counter(row.get("vendor", "") for row in samples).items())) != summary.get("vendor_counts"):
    die("厂商统计与摘要不一致")
if set(cat_by_name) != set(source_cat_counts):
    die("类别映射集合与样本不一致")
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

for suite in suites:
    if suite.get("case_count") != len(suite.get("case_ids", [])):
        die(f"测试场景 {suite.get('id')} 的案例数量不一致")
    if len(set(suite.get("case_ids", []))) != len(suite.get("case_ids", [])):
        die(f"测试场景 {suite.get('id')} 有重复案例 ID")
hardware = coverage.get("hardware_evidence", {})
if hardware.get("status") != "none" or hardware.get("verified_devices") != []:
    die("真机证据边界标记错误")

nonexport_count = sum(source_nonexport_counts.values())
config_categories = [c for c in categories if c.get("exportable_sample_count", 0) > 0]
covered_categories = [c for c in config_categories if c.get("scenario_refs")]
missing_categories = [c for c in config_categories if not c.get("scenario_refs")]
needs_prereq = [r for r in samples if r.get("cmd_gap_status") == "支持（需先配前置）"]
unsupported = [r for r in samples if r.get("cmd_gap_status") == "不支持"]
print(f"R8 覆盖映射：PASS（{len(samples)}/{summary['sample_count']} 条脱敏元数据；SHA-256 {digest[:16]}；{len(categories)} 个类别无遗漏）")
print("命令样本状态：" + "；".join(f"{k} {v}" for k, v in sorted(status_counts.items())))
print(f"配置导出类别场景覆盖：{len(covered_categories)}/{len(config_categories)}；查询/维护类 {nonexport_count} 条不属于配置导出自检")
if missing_categories:
    print("R8 场景类别缺口：" + "；".join(f"{cat['category']} {sum(1 for r in samples if r['category'] == cat['category'] and r['r8_export_scope'] == 'configuration_export')} 条" for cat in missing_categories))
if needs_prereq:
    print(f"需先配前置后再验证的样本：{len(needs_prereq)} 条")
if unsupported:
    print(f"模拟器标记不支持的样本：{len(unsupported)} 条")
print("证据边界：本清单为模拟器样本与配置场景映射，不代表命令逐条重放或真机验证；本轮无真机证据。")
