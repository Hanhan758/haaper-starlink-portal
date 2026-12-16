#!/usr/bin/env python3
"""GitHub Actions 自动总控脚本：跨三颗卫星仓库拉取标准标签并同步门户 JSON。"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAT_FILE = ROOT / "data/satellites.json"
CONTRIB_FILE = ROOT / "data/contributors.json"

UNLOCK_LABEL = "starlink:unlock"
TRACK_LABELS = {
    "starlink:builder": "builder",
    "starlink:guardian": "guardian",
    "starlink:evangelist": "evangelist",
}


def github_get(url: str, token: str | None, *, missing_ok: bool = False) -> dict | list[dict] | None:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "haaper-starlink-sync/1.0",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        if missing_ok and err.code in (404, 410):
            print(f"[SKIP] 仓库暂未公开或不存在: {url} (HTTP {err.code})")
            return None
        raise RuntimeError(f"GitHub API 请求失败 ({err.code}): {url}") from err


def labeled_items(repo: str, label: str, state: str, token: str | None):
    page = 1
    while True:
        params = {"state": state, "labels": label, "per_page": 100, "page": page,
                  "sort": "created", "direction": "asc"}
        items = github_get(
            f"https://api.github.com/repos/{repo}/issues?" + urllib.parse.urlencode(params),
            token,
        )
        if not isinstance(items, list):
            raise RuntimeError(f"GitHub API 标签结果格式错误：{repo}")
        yield from items
        if len(items) < 100:
            return
        page += 1


def sync_nodes(dry_run: bool) -> dict:
    sat_data = json.loads(SAT_FILE.read_text(encoding="utf-8"))
    contrib_data = json.loads(CONTRIB_FILE.read_text(encoding="utf-8"))
    token = os.environ.get("STARLINK_SYNC_TOKEN") or os.environ.get("GITHUB_TOKEN")

    unlock_hits: int | None = None
    synced_repos = 0
    skipped_repos = 0
    planned_repos = 0
    existing_members = {m["member_id"]: m for m in contrib_data.get("contributors", [])}

    # The campaign counter belongs to TalosBrain; other satellites retain their own wall entries.
    for sat in sat_data.get("satellites", []):
        repo = sat.get("github_repo")
        if not repo:
            continue
        if dry_run:
            planned_repos += 1
            continue

        # The destination is public; an authenticated read must not widen its visibility.
        repo = urllib.parse.quote(repo, safe="/")
        metadata = github_get(f"https://api.github.com/repos/{repo}", token, missing_ok=True)
        if not isinstance(metadata, dict) or metadata.get("visibility") != "public":
            print(f"[SKIP] 不同步非公开来源：{repo}")
            skipped_repos += 1
            continue

        sat["missions_count"] = len({
            item["id"] for item in labeled_items(repo, "starlink:mission", "open", token)
            if "pull_request" not in item
        })
        pulls: dict[int, str | None] = {}

        def merged_at(item: dict) -> str | None:
            number = item["number"]
            if number not in pulls:
                data = github_get(f"https://api.github.com/repos/{repo}/pulls/{number}", token)
                if not isinstance(data, dict) or "merged_at" not in data:
                    raise RuntimeError(f"GitHub API 合并状态无法确认：{repo}#{number}")
                pulls[number] = data["merged_at"]
            return pulls[number]

        is_talosbrain = sat["id"] == "talosbrain"
        accepted: dict[int, dict] = {}
        if is_talosbrain:
            for item in labeled_items(repo, UNLOCK_LABEL, "all", token):
                if "pull_request" not in item or (
                    item.get("state") == "closed" and merged_at(item)
                ):
                    accepted[item["id"]] = item
            unlock_hits = len(accepted)

        for label, track in TRACK_LABELS.items():
            items = {item["id"]: item for item in labeled_items(repo, label, "closed", token)}
            if is_talosbrain and track == "guardian":
                # The check-in template applies guardian before it's accepted.
                items = {
                    issue_id: item for issue_id, item in items.items()
                    if "pull_request" in item
                }
                items.update({
                    issue_id: item for issue_id, item in accepted.items()
                    if label in {entry["name"] for entry in item.get("labels", [])}
                })

            for item in items.values():
                if "pull_request" in item:
                    date = merged_at(item)
                else:
                    if item.get("state_reason") in {"not_planned", "duplicate"} and item["id"] not in accepted:
                        continue
                    date = item.get("closed_at") or item.get("created_at")
                if not date:
                    continue
                user = item.get("user") or {}
                login = user.get("login")
                if not login:
                    continue
                member = existing_members.get(login)
                if not member:
                    member = {
                        "member_id": login,
                        "display_name": login,
                        "tagline": f"星链共建者 · 来自 {sat['name'].split(' · ')[0]}",
                        "profile_url": user.get("html_url", f"https://github.com/{login}"),
                        "is_placeholder": False,
                        "level": "explorer",
                        "tracks": [track],
                        "satellites": [sat["id"]],
                        "contributions": [],
                    }
                    existing_members[login] = member
                    contrib_data["contributors"].append(member)
                if track not in member["tracks"]:
                    member["tracks"].append(track)
                if sat["id"] not in member["satellites"]:
                    member["satellites"].append(sat["id"])
                evidence_url = item.get("html_url", "")
                if evidence_url and not any(c.get("evidence_url") == evidence_url for c in member["contributions"]):
                    member["contributions"].append(
                        {
                            "satellite": sat["id"],
                            "track": track,
                            "title": item.get("title", "社区贡献"),
                            "evidence_url": evidence_url,
                            "recorded_at": date[:10],
                        }
                    )
                if len(member["contributions"]) >= 3 and member.get("level") == "explorer":
                    member["level"] = "navigator"
        synced_repos += 1

    if unlock_hits is not None:
        sat_data["unlock_campaign"]["current"] = unlock_hits

    summary = {
        "dry_run": dry_run,
        "synced_repos": synced_repos,
        "skipped_repos": skipped_repos,
        "planned_repos": planned_repos,
        "unlock_current": sat_data.get("unlock_campaign", {}).get("current", 0),
        "unlock_target": sat_data.get("unlock_campaign", {}).get("target", 20),
        "total_contributors": sum(not member.get("is_placeholder") for member in existing_members.values()),
    }

    if not dry_run:
        SAT_FILE.write_text(json.dumps(sat_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        CONTRIB_FILE.write_text(json.dumps(contrib_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    return summary


def main() -> int:
    parser = argparse.ArgumentParser(description="跨三颗卫星仓库同步星链门户数据")
    parser.add_argument("--dry-run", action="store_true", help="离线演练模式，不请求网络且不写盘")
    args = parser.parse_args()
    summary = sync_nodes(dry_run=args.dry_run)
    print(f"[OK] 星链总控同步完成: {json.dumps(summary, ensure_ascii=False)}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except RuntimeError as err:
        print(f"[FAIL] {err}", file=sys.stderr)
        raise SystemExit(1)
