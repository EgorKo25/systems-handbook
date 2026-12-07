# Release run discovery

`release_discovery.py` is a standard-library module for a release watcher.
Place it next to the watcher and call
`find_release_run(api, revision, repository=REPO, workflow=WORKFLOW)`
after the watcher checks the revision's merged pull request. Pass the watcher's
authenticated, repository-scoped JSON API reader. The function returns the
eligible run with the highest run number, or `None` if no run qualifies.

Run the synthetic tests from the repository root:

```bash
python3 -B scripts/ops/test_release_discovery.py
```
