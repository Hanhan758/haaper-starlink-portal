#!/usr/bin/env python3
"""校验 Haaper 星链实验室多页面门户数据完整性、脱敏边界与 TALOS DS7 视觉约束。"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VALID_TRACKS = {"builder", "guardian", "evangelist"}
VALID_STATUS = {"active", "preparing", "preview"}
FORBIDDEN_PATTERNS = [
    (re.compile(r"/Users/[A-Za-z0-9_.-]+"), "禁止出现本机绝对路径 /Users/..."),
    (re.compile(r"sk-[A-Za-z0-9]{20,}"), "疑似泄露 API Key"),
    (re.compile(r"sanctum\.ontos"), "禁止引用高密私密数据库 sanctum.ontos"),
]


def load_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise RuntimeError(f"无法解析 JSON 文件 {path.relative_to(ROOT)}: {exc}") from exc


def check_required_files() -> None:
    required = [
        "index.html",
        "satellites.html",
        "wall.html",
        "stage.html",
        "roadmap.html",
        "assets/talos-tokens-v3.css",
        "assets/talos-tokens-v2.css",
        "assets/styles.css",
        "assets/app.js",
        "assets/pages.js",
        "assets/pages.css",
        "data/satellites.json",
        "data/contributors.json",
        "data/schedule.json",
        "docs/PROJECT_CHARTER.md",
        "docs/PROJECT_SCHEDULE.md",
        "docs/README_OBSERVER.md",
        "docs/GOOD_FIRST_MISSIONS.md",
        "docs/CONTRIBUTING_WALL.md",
        "docs/LAUNCH_RECRUIT_TALOSBRAIN.md",
        "docs/WEEKLY_DIGEST_TEMPLATE.md",
    ]
    missing = [rel for rel in required if not (ROOT / rel).exists()]
    if missing:
        raise RuntimeError(f"缺少必备文件: {', '.join(missing)}")


def check_ds7_styles() -> None:
    css = (ROOT / "assets/styles.css").read_text(encoding="utf-8")
    if "@layer talos.component" not in css:
        raise RuntimeError("DS7 违规：styles.css 未使用 @layer talos.component")
    if "!important" in css:
        raise RuntimeError("DS7 违规：styles.css 不得包含 !important")
    if re.search(r"#[0-9a-fA-F]{3,8}\b", css) or re.search(r"\brgba?\(", css):
        raise RuntimeError("DS7 违规：styles.css 包含字面色值，必须全部使用 var(--talos-*)")


def validate_data() -> tuple[int, int, int, int]:
    sat_data = load_json(ROOT / "data/satellites.json")
    valid_sats = {s["id"] for s in sat_data.get("satellites", []) if s.get("status") in VALID_STATUS}
    if len(valid_sats) < 3:
        raise RuntimeError("satellites.json 需至少包含 3 颗有效卫星")

    contrib_data = load_json(ROOT / "data/contributors.json")
    valid_levels = {lv["id"] for lv in contrib_data.get("levels", [])}
    real_count = 0
    placeholder_count = 0
    for m in contrib_data.get("contributors", []):
        if m.get("level") not in valid_levels:
            raise RuntimeError(f"成员 {m.get('member_id')} level 非法: {m.get('level')}")
        if any(t not in VALID_TRACKS for t in m.get("tracks", [])):
            raise RuntimeError(f"成员 {m.get('member_id')} tracks 非法")
        if m.get("is_placeholder"):
            placeholder_count += 1
        else:
            real_count += 1

    sched_data = load_json(ROOT / "data/schedule.json")
    weeks = len(sched_data.get("weeks", []))
    if weeks != 6:
        raise RuntimeError(f"schedule.json 应包含 6 周排期，当前为 {weeks}")
    return len(valid_sats), real_count, placeholder_count, weeks


def scan_sensitive_leaks() -> None:
    errors: list[str] = []
    for path in ROOT.rglob("*"):
        if path.is_dir() or ".git" in path.parts or path.name == "validate_portal.py":
            continue
        if path.suffix.lower() not in {".html", ".css", ".js", ".json", ".md", ".txt"}:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for pattern, msg in FORBIDDEN_PATTERNS:
            if pattern.search(text):
                errors.append(f"{path.relative_to(ROOT)}: {msg}")
    if errors:
        raise RuntimeError("脱敏检查未通过:\n" + "\n".join(errors))


def main() -> int:
    check_required_files()
    check_ds7_styles()
    sats, real_c, ph_c, weeks = validate_data()
    scan_sensitive_leaks()
    print(
        f"[OK] DS7 + 数据 + 脱敏全部通过：5 页面 · 卫星={sats} · 正式上墙={real_c} · 虚位={ph_c} · 标准排期={weeks}周 · 零字面色值/零泄露。"
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except RuntimeError as err:
        print(f"[FAIL] {err}", file=sys.stderr)
        raise SystemExit(1)
