#!/usr/bin/env python3
"""Real Chromium regression for immediate Enter submission of new zone titles."""
from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright


def parse_args():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("page", help="HTML page to test")
    p.add_argument("--runs", type=int, default=30)
    return p.parse_args()


async def run(page_path: Path, runs: int) -> int:
    errors: list[str] = []
    results: list[dict] = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context()
        page = await context.new_page()
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        await page.goto(page_path.resolve().as_uri())
        await page.wait_for_function("window.NEX_ZONES && window.NE && window.NE.UI")

        for i in range(1, runs + 1):
            created = await page.evaluate("""(i) => {
              const z = NEX_ZONES.add('Enter test ' + i);
              const input = document.querySelector('#zones .zt input');
              return { id: z && z.id, hasInput: !!input, focusedImmediately: !!input && document.activeElement === input };
            }""", i)
            pressed = False
            if created.get("hasInput"):
                await page.keyboard.press("Enter")
                pressed = True
            submitted = await page.evaluate("""(arg) => {
              const z = NEX_ZONES.list().find((item) => item.id === arg.id);
              return { inputGone: !document.querySelector('#zones .zt input'), name: z && z.name };
            }""", {"id": created.get("id")})
            ok = bool(created.get("focusedImmediately") and pressed and submitted.get("inputGone") and submitted.get("name") == f"Enter test {i}")
            results.append({"iteration": i, "focused_immediately": created.get("focusedImmediately", False), "submitted": bool(submitted.get("inputGone") and submitted.get("name") == f"Enter test {i}"), "passed": ok})
            if created.get("id"):
                await page.evaluate("(id) => NEX_ZONES.remove(id)", created["id"])

        await browser.close()

    passed = sum(1 for r in results if r["passed"])
    report = {"page": str(page_path.resolve()), "runs": runs, "passed": passed, "page_errors": errors, "failed_iterations": [r["iteration"] for r in results if not r["passed"]]}
    print(json.dumps(report, ensure_ascii=False))
    return 0 if passed == runs and not errors else 1


if __name__ == "__main__":
    args = parse_args()
    raise SystemExit(asyncio.run(run(Path(args.page), args.runs)))
