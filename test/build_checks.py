import importlib.util
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


BUILD = load_module(ROOT / "build.py", "netsim_build")
PACKAGER = load_module(ROOT / "package_windows.py", "netsim_package_windows")


class BuildChecks(unittest.TestCase):
    def test_single_version_is_injected_into_source_and_html(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "VERSION").write_text("9.8.7\n", encoding="utf-8")
            (root / "engine").mkdir()
            (root / "engine" / "shell.html").write_text(
                '<html><meta name="netsim-version" content="@@NETSIM_VERSION@@">\n'
                '<!--@mod module.js | test-->\n</html>', encoding="utf-8")
            (root / "module.js").write_text("const APP_VERSION='@@NETSIM_VERSION@@';", encoding="utf-8")
            out = BUILD.build_page(root)
            html = out.read_text(encoding="utf-8")
            self.assertEqual(html.count("9.8.7"), 2)
            self.assertNotIn("@@NETSIM_VERSION@@", html)

    def test_missing_module_fails_build(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "VERSION").write_text("1.2.3\n", encoding="utf-8")
            (root / "engine").mkdir()
            (root / "engine" / "shell.html").write_text(
                '<html><meta name="netsim-version" content="@@NETSIM_VERSION@@">\n'
                '<!--@mod absent.js | required-->\n</html>', encoding="utf-8")
            with self.assertRaises(FileNotFoundError):
                BUILD.build_page(root)

    def test_windows_package_version_and_hash_are_consistent(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "VERSION").write_text("3.4.5\n", encoding="utf-8")
            source, html_path, output = root / "base.zip", root / "app.html", root / "updated.zip"
            html = b'<html><meta name="netsim-version" content="3.4.5"></html>'
            html_path.write_bytes(html)
            with zipfile.ZipFile(source, "w") as z:
                z.writestr(PACKAGER.PACKAGE_ENTRY, json.dumps({"name": "netsim", "version": "0.1.0"}))
                z.writestr(PACKAGER.HTML_ENTRY, b"old")
                z.writestr("NetSim/keep.txt", "preserved")
            PACKAGER.package_windows(source, html_path, output, root)
            PACKAGER.verify_package(output, "3.4.5")
            with zipfile.ZipFile(output) as z:
                self.assertEqual(z.read(PACKAGER.HTML_ENTRY), html)
                self.assertEqual(json.loads(z.read(PACKAGER.PACKAGE_ENTRY))["version"], "3.4.5")
                self.assertEqual(z.read("NetSim/keep.txt"), b"preserved")

    def test_package_refuses_wrong_page_version(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "VERSION").write_text("3.4.5\n", encoding="utf-8")
            source, html_path, output = root / "base.zip", root / "app.html", root / "updated.zip"
            html_path.write_text('<meta name="netsim-version" content="3.4.4">', encoding="utf-8")
            with zipfile.ZipFile(source, "w") as z:
                z.writestr(PACKAGER.PACKAGE_ENTRY, '{"version":"0.1.0"}')
            with self.assertRaises(ValueError):
                PACKAGER.package_windows(source, html_path, output, root)


if __name__ == "__main__":
    unittest.main(verbosity=2)
