"""用最新单文件网页更新现有 Windows Electron ZIP，并统一写入 VERSION。"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
APP_DIR = "NetSim/resources/app/"
HTML_ENTRY = APP_DIR + "index.html"
PACKAGE_ENTRY = APP_DIR + "package.json"
BUILD_ENTRY = APP_DIR + "BUILD-METADATA.json"


def read_version(project_root: Path) -> str:
    version = (Path(project_root) / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?", version):
        raise ValueError(f"VERSION 格式无效: {version!r}")
    return version


def package_windows(source_zip: Path, html_file: Path, output_zip: Path, project_root: Path = ROOT) -> Path:
    source_zip, html_file, output_zip = map(Path, (source_zip, html_file, output_zip))
    version = read_version(project_root)
    html = html_file.read_bytes()
    html_text = html.decode("utf-8")
    if not re.search(r'<meta\s+name="netsim-version"\s+content="' + re.escape(version) + r'"\s*/?>', html_text):
        raise ValueError("网页产物的 netsim-version 与 VERSION 不一致")
    if "@@NETSIM_VERSION@@" in html_text or "<!--@" in html_text:
        raise ValueError("网页产物仍含未构建占位符")
    if not source_zip.is_file():
        raise FileNotFoundError(f"Windows 源 ZIP 不存在: {source_zip}")
    with zipfile.ZipFile(source_zip) as archive:
        try:
            package = json.loads(archive.read(PACKAGE_ENTRY).decode("utf-8"))
        except KeyError as exc:
            raise ValueError(f"Windows 包缺少 {PACKAGE_ENTRY}") from exc
    package["version"] = version
    package_bytes = (json.dumps(package, ensure_ascii=False, separators=(", ", ": ")) + "\n").encode("utf-8")
    build_info = {
        "version": version,
        "source": "VERSION",
        "html_sha256": hashlib.sha256(html).hexdigest(),
    }
    build_bytes = (json.dumps(build_info, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    output_zip.parent.mkdir(parents=True, exist_ok=True)
    if source_zip.resolve() == output_zip.resolve():
        raise ValueError("Windows 更新包必须输出为独立文件，不覆盖原始 ZIP")
    shutil.copy2(source_zip, output_zip)
    with tempfile.TemporaryDirectory(prefix="netsim-package-") as temp:
        stage = Path(temp)
        entries = {
            HTML_ENTRY: html,
            PACKAGE_ENTRY: package_bytes,
            BUILD_ENTRY: build_bytes,
        }
        for name, content in entries.items():
            staged = stage / name
            staged.parent.mkdir(parents=True, exist_ok=True)
            staged.write_bytes(content)
        subprocess.run(
            ["zip", "-q", str(output_zip.resolve()), HTML_ENTRY, PACKAGE_ENTRY, BUILD_ENTRY],
            cwd=stage,
            check=True,
        )
    verify_package(output_zip, version, build_info["html_sha256"])
    return output_zip


def verify_package(archive_path: Path, expected_version: str, expected_sha256: str | None = None) -> None:
    with zipfile.ZipFile(archive_path) as archive:
        html = archive.read(HTML_ENTRY)
        package = json.loads(archive.read(PACKAGE_ENTRY).decode("utf-8"))
        info = json.loads(archive.read(BUILD_ENTRY).decode("utf-8"))
    text = html.decode("utf-8")
    if package.get("version") != expected_version or info.get("version") != expected_version:
        raise ValueError("Windows 包的 package.json / 构建清单版本不一致")
    if not re.search(r'<meta\s+name="netsim-version"\s+content="' + re.escape(expected_version) + r'"\s*/?>', text):
        raise ValueError("Windows 包内 HTML 版本与 VERSION 不一致")
    digest = hashlib.sha256(html).hexdigest()
    if info.get("html_sha256") != digest or (expected_sha256 and digest != expected_sha256):
        raise ValueError("Windows 包 HTML SHA-256 与构建清单不一致")


def main() -> int:
    version = read_version(ROOT)
    sources = sorted((ROOT / "download").glob("NetSim-win64-v*.zip"))
    if not sources:
        raise FileNotFoundError("download/ 中没有可用的 Windows ZIP 基包")
    source_zip = sources[-1]
    html = ROOT / "dist" / "网络设备模拟器.html"
    output = ROOT / "dist" / f"NetSim-win64-v{version}.zip"
    result = package_windows(source_zip, html, output, ROOT)
    print(f"ok {result} {result.stat().st_size} version={version}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        raise SystemExit(f"Windows 打包失败: {exc}")
