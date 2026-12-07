"""Find the newest eligible run for an exact release revision."""

from itertools import count
from urllib.parse import quote, urlencode

PAGE_SIZE = 12


def find_release_run(api, revision, *, repository, workflow):
    """Use a repository-scoped API reader and return a run or None."""
    workflow_file = quote(workflow.rsplit("/", 1)[-1], safe="")
    endpoint = f"actions/workflows/{workflow_file}/runs"
    candidate = None

    for page in count(1):
        query = urlencode({
            "branch": "main",
            "head_sha": revision,
            "per_page": PAGE_SIZE,
            "page": page,
        })
        runs = api(f"{endpoint}?{query}")["workflow_runs"]
        for run in runs:
            if (
                run.get("head_sha") == revision
                and run.get("path") == workflow
                and run.get("head_branch") == "main"
                and run.get("event") == "push"
                and (run.get("head_repository") or {}).get("full_name") == repository
                and run.get("status") == "completed"
                and run.get("conclusion") == "success"
                and (candidate is None or run["run_number"] > candidate["run_number"])
            ):
                candidate = run

        if len(runs) < PAGE_SIZE:
            return candidate
