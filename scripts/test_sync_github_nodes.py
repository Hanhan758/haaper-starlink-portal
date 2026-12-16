import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import sync_github_nodes as sync


def issue(number, *, state="open", guardian=True, pr=False, accepted=True):
    labels = [{"name": sync.UNLOCK_LABEL}] if accepted else []
    if guardian:
        labels.append({"name": "starlink:guardian"})
    item = {
        "id": 1000 + number, "number": number, "state": state, "labels": labels,
        "created_at": "2026-12-08T00:00:00Z", "title": f"fixture {number}",
        "html_url": f"https://github.com/example/brain/issues/{number}",
        "user": {"login": f"fixture{number}"},
    }
    if pr:
        item["pull_request"] = {}
    return item


class SyncTest(unittest.TestCase):
    def setUp(self):
        self.files = tempfile.TemporaryDirectory()
        self.addCleanup(self.files.cleanup)
        self.sat = Path(self.files.name) / "sat.json"
        self.con = Path(self.files.name) / "con.json"
        self.sat.write_text(json.dumps({
            "unlock_campaign": {"current": 1, "target": 20},
            "satellites": [
                {"id": "talosbrain", "github_repo": "example/brain", "name": "Brain", "missions_count": 7},
                {"id": "preview", "github_repo": "example/preview", "name": "Preview"},
            ],
        }))
        self.con.write_text('{"contributors": []}')
        self.enterContext(patch.multiple(sync, SAT_FILE=self.sat, CONTRIB_FILE=self.con))
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))

    def test_counts_accepted_reports_and_merged_pr_once(self):
        report = issue(1)
        merged_pr = issue(2, state="closed", pr=True)
        unmerged_pr = issue(3, state="closed", pr=True)
        unreviewed = issue(4, state="closed", accepted=False)
        def get(url, _token, **_kwargs):
            u = urlparse(url)
            if u.path.endswith("/preview"):
                return {"visibility": "private"}
            if u.path.endswith("/brain"):
                return {"visibility": "public"}
            self.assertNotIn("/preview/", u.path)
            if "/pulls/" in u.path:
                return {"merged_at": "2026-12-09T00:00:00Z" if u.path.endswith("/2") else None}
            q = parse_qs(u.query)
            label = q["labels"][0]
            if label == sync.UNLOCK_LABEL:
                self.assertEqual(q["state"], ["all"])
                return [report, report, merged_pr, unmerged_pr]
            if label == "starlink:guardian":
                return [merged_pr, unmerged_pr, unreviewed]
            return []

        with patch.object(sync, "github_get", side_effect=get):
            result = sync.sync_nodes(dry_run=False)
        self.assertEqual(result["unlock_current"], 2)
        self.assertEqual(result["synced_repos"], 1)
        self.assertEqual(result["skipped_repos"], 1)
        members = json.loads(self.con.read_text())["contributors"]
        self.assertEqual({m["member_id"] for m in members}, {"fixture1", "fixture2"})
        self.assertTrue(all(len(m["contributions"]) == 1 for m in members))
        self.assertEqual(json.loads(self.sat.read_text())["satellites"][0]["missions_count"], 0)

    def test_valid_empty_result_can_return_zero(self):
        with patch.object(sync, "github_get", side_effect=lambda url, *_a, **_kw:
                          [] if "/issues?" in url else {"visibility": "public"}):
            self.assertEqual(sync.sync_nodes(dry_run=False)["unlock_current"], 0)

    def test_unavailable_source_keeps_last_known_count(self):
        with patch.object(sync, "github_get", return_value=None) as get:
            self.assertEqual(sync.sync_nodes(dry_run=False)["unlock_current"], 1)
        self.assertEqual(get.call_count, 2)

    def test_api_failure_does_not_publish_partial_result(self):
        start = self.sat.read_bytes(), self.con.read_bytes()
        with patch.object(sync, "github_get", side_effect=[{"visibility": "public"}, RuntimeError("API")]):
            with self.assertRaisesRegex(RuntimeError, "API"):
                sync.sync_nodes(dry_run=False)
        self.assertEqual((self.sat.read_bytes(), self.con.read_bytes()), start)

    def test_dry_run_is_read_only_and_offline(self):
        start = self.sat.read_bytes(), self.con.read_bytes()
        with patch.object(sync, "github_get") as get:
            self.assertEqual(sync.sync_nodes(dry_run=True)["planned_repos"], 2)
            get.assert_not_called()
        self.assertEqual((self.sat.read_bytes(), self.con.read_bytes()), start)

    def test_label_query_reads_past_first_page(self):
        with patch.object(sync, "github_get", side_effect=[[{}] * 100, [{}]]) as get:
            self.assertEqual(len(list(sync.labeled_items("example/brain", "label", "all", None))), 101)
        self.assertEqual(parse_qs(urlparse(get.call_args.args[0]).query)["page"], ["2"])


if __name__ == "__main__":
    unittest.main()
