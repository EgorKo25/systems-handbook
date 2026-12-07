"""Synthetic release discovery tests. No network client is used."""

import unittest
from urllib.parse import parse_qs, urlsplit

from release_discovery import find_release_run


REVISION = "a" * 40
OTHER = "b" * 40
REPOSITORY = "example/handbook"
WORKFLOW = ".github/workflows/pages.yml"


def run(number, **fields):
    record = {
        "id": number + 100,
        "run_number": number,
        "head_sha": REVISION,
        "path": WORKFLOW,
        "head_branch": "main",
        "event": "push",
        "head_repository": {"full_name": REPOSITORY},
        "status": "completed",
        "conclusion": "success",
    }
    record.update(fields)
    return record


class DiscoveryTests(unittest.TestCase):
    def discover(self, rows, *, honor_sha_filter=True):
        self.pages = []

        def api(path):
            request = urlsplit(path)
            self.assertEqual(request.path, "actions/workflows/pages.yml/runs")
            params = parse_qs(request.query)
            page = len(self.pages) + 1
            self.assertEqual(params, {
                "branch": ["main"],
                "head_sha": [REVISION],
                "per_page": ["12"],
                "page": [str(page)],
            })
            self.pages.append(page)
            source = rows
            if honor_sha_filter:
                source = [record for record in rows if record["head_sha"] == params["head_sha"][0]]
            offset = 12 * (page - 1)
            return {"workflow_runs": source[offset:offset + 12]}

        return find_release_run(api, REVISION, repository=REPOSITORY, workflow=WORKFLOW)

    def test_exact_sha_keeps_original_position_thirteen_visible(self):
        target = run(1)
        feed = [run(number, head_sha=OTHER) for number in range(13, 1, -1)] + [target]
        self.assertNotIn(target, feed[:12])
        self.assertEqual(self.discover(feed), target)
        self.assertEqual(self.pages, [1])

    def test_exact_sha_failures_require_the_second_page(self):
        target = run(1)
        preceding = [
            run(number, **fields)
            for number, fields in enumerate([
                {"conclusion": "failure"}, {"conclusion": "cancelled"},
                {"conclusion": None, "status": "queued"},
                {"conclusion": None, "status": "in_progress"},
            ] * 3, start=2)
        ]
        self.assertEqual(self.discover([*preceding, target]), target)
        self.assertEqual(self.pages, [1, 2])

    def test_local_checks_still_reject_a_noisy_filtered_response(self):
        target = run(1)
        invalid = [
            {"head_sha": OTHER},
            {"path": ".github/workflows/other.yml"},
            {"head_branch": "side"},
            {"event": "workflow_dispatch"},
            {"event": "pull_request"},
            {"head_repository": {"full_name": "example/fork"}},
        ] * 2
        feed = [run(number, **fields) for number, fields in enumerate(invalid, start=2)]
        self.assertEqual(self.discover([*feed, target], honor_sha_filter=False), target)
        self.assertEqual(self.pages, [1, 2])

    def test_collects_maximum_from_all_pages(self):
        target = run(500)
        rows = [run(400), *[run(number) for number in range(23)], target, run(450)]
        self.assertEqual(self.discover(rows), target)
        self.assertEqual(self.pages, [1, 2, 3])

    def test_full_last_page_then_empty_page(self):
        rows = [run(number) for number in range(12)]
        self.assertEqual(self.discover(rows), run(11))
        self.assertEqual(self.pages, [1, 2])

    def test_requires_exact_completed_and_success_values(self):
        rows = [
            run(1, status="in_progress"),
            run(2, status="queued", conclusion=None),
            run(3, conclusion="failure"),
            run(4, conclusion="Success"),
            run(5, status=None),
            run(6, head_repository=None),
        ]
        missing_status = run(7)
        missing_status.pop("status")
        missing_conclusion = run(8)
        missing_conclusion.pop("conclusion")
        self.assertIsNone(self.discover([*rows, missing_status, missing_conclusion]))
        self.assertEqual(self.pages, [1])

    def test_empty_result(self):
        self.assertIsNone(self.discover([]))
        self.assertEqual(self.pages, [1])


if __name__ == "__main__":
    unittest.main(verbosity=2)
