"""网络设备模拟器单文件构建器。

从根目录 VERSION 读取唯一版本号，组装 engine/shell.html 并输出到 dist/。
任何缺失的依赖模块都会导致构建失败，避免静默生成不完整页面；
唯一例外是现网数据 topo_dgfj.js（不进公开仓库），缺失时跳过。
"""
from __future__ import annotations

import glob
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VERSION_RE = re.compile(r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?")
# 现网数据不进公开仓库：缺这些模块时跳过，其余依赖缺失仍然报错。
OPTIONAL_MODULES = {"topo_dgfj.js"}


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def read_version(project_root: Path) -> str:
    version = read_text(project_root / "VERSION").strip()
    if not VERSION_RE.fullmatch(version):
        raise ValueError(f"VERSION 格式无效: {version!r}")
    return version


def required_path(project_root: Path, relative: str) -> Path:
    path = (project_root / relative).resolve()
    try:
        path.relative_to(project_root.resolve())
    except ValueError as exc:
        raise ValueError(f"构建依赖路径越界: {relative}") from exc
    if not path.is_file():
        raise FileNotFoundError(f"构建依赖缺失: {relative}")
    return path


def build_page(project_root: Path = ROOT, output: Path | None = None) -> Path:
    project_root = Path(project_root).resolve()
    version = read_version(project_root)
    shell = required_path(project_root, "engine/shell.html")
    source = read_text(shell)

    def style(match: re.Match[str]) -> str:
        rel = match.group(1).strip()
        return "<style>\n" + read_text(required_path(project_root, rel)) + "</style>\n"

    def fragment(match: re.Match[str]) -> str:
        folder, title = [part.strip() for part in match.group(1).split("|", 1)]
        directory = (project_root / folder).resolve()
        try:
            directory.relative_to(project_root)
        except ValueError as exc:
            raise ValueError(f"构建依赖路径越界: {folder}") from exc
        if not directory.is_dir():
            raise FileNotFoundError(f"构建片段目录缺失: {folder}")
        files = sorted(directory.glob("*.js"))
        if not files:
            raise FileNotFoundError(f"构建片段目录为空: {folder}")
        parts = [read_text(required_path(project_root, str(p.relative_to(project_root)))) for p in files]
        return (
            f"<script>\n/* ===== {title}（{folder}/*.js） ===== */\n"
            "(function (global) {\n  'use strict';\n\n"
            + "\n".join(parts)
            + "\n})(window);\n</script>\n"
        )

    def module(match: re.Match[str]) -> str:
        rel, title = [part.strip() for part in match.group(1).split("|", 1)]
        if rel in OPTIONAL_MODULES and not (project_root / rel).is_file():
            print(f"跳过（文件不在）：{rel}")
            return ""
        path = required_path(project_root, rel)
        return f"<script>\n/* ===== {title}（{rel}） · Copyright (c) 2026 MQ ===== */\n{read_text(path)}\n</script>\n"

    source = re.sub(r"<!--@style (.+?)-->\s*\n", style, source)
    source = re.sub(r"<!--@frag (.+?)-->\s*\n", fragment, source)
    source = re.sub(r"<!--@mod (.+?)-->\s*\n", module, source)
    if "<!--@" in source:
        raise ValueError("存在未识别的构建占位符")
    placeholder_count = source.count("@@NETSIM_VERSION@@")
    if placeholder_count < 2:
        raise ValueError("HTML 缺少版本注入点（meta 与应用内版本应同时注入）")
    source = source.replace("@@NETSIM_VERSION@@", version)
    if "@@NETSIM_VERSION@@" in source:
        raise ValueError("版本注入未完成")

    if output is None:
        output_path = project_root / "dist" / "网络设备模拟器.html"
    else:
        output_path = Path(output)
        if not output_path.is_absolute():
            output_path = project_root / output_path
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(source, encoding="utf-8")
    return output_path


def main(argv: list[str]) -> int:
    output = Path(argv[1]) if len(argv) > 1 else None
    path = build_page(ROOT, output)
    print(f"ok {path} {path.stat().st_size}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv))
    except Exception as exc:
        print(f"构建失败: {exc}", file=sys.stderr)
        raise SystemExit(1)
