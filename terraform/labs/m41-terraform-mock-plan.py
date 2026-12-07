#!/usr/bin/env python3
"""Probe Terraform 1.17.1 mock values using only the built-in provider."""

import argparse
import csv
import json
from pathlib import Path
import subprocess
import tempfile
from textwrap import indent


VERSION = "1.17.1"
PROVIDER = "terraform.io/builtin/terraform"
RESOURCE = "terraform_data.fixture"
VALUE = "m41-fixture-id"
MAIN = '''terraform {
  required_providers {
    terraform = { source = "terraform.io/builtin/terraform" }
  }
}
resource "terraform_data" "fixture" {}
'''
RUN = f'''
run "inspect_plan" {{
  command = plan
  assert {{
    condition     = {RESOURCE}.id == "{VALUE}"
    error_message = "Mock id is not the fixture value."
  }}
}}
'''


def test_hcl(scope, during_plan):
    timing = "  override_during = plan\n" if during_plan else ""
    if scope == "mock_resource":
        block = f'mock_resource "terraform_data" {{\n{timing}  defaults = {{ id = "{VALUE}" }}\n}}'
        return 'mock_provider "terraform" {\n' + indent(block, "  ") + "\n}\n" + RUN
    return (
        'mock_provider "terraform" {}\n'
        f"override_resource {{\n  target = {RESOURCE}\n{timing}  values = {{ id = \"{VALUE}\" }}\n}}\n"
        + RUN
    )


def exercise(cli, root, scope, during_plan, env):
    phase = "plan" if during_plan else "default"
    case = root / f"{scope}-{phase}"
    case.mkdir()
    (case / "main.tf").write_text(MAIN)
    (case / "fixture.tftest.hcl").write_text(test_hcl(scope, during_plan))
    options = {"cwd": case, "env": env, "capture_output": True, "text": True, "timeout": 15}
    initialized = subprocess.run([str(cli), "init", "-backend=false", "-input=false", "-no-color"], **options)
    assert initialized.returncode == 0, (initialized.stdout, initialized.stderr)
    assert f"{PROVIDER} is built in to Terraform" in initialized.stdout, initialized.stdout
    result = subprocess.run([str(cli), "test", "-verbose", "-json"], **options)
    events = [json.loads(line) for line in result.stdout.splitlines()]
    plan = next(event["test_plan"] for event in events if event["type"] == "test_plan")
    assert not any(event["type"] == "test_state" for event in events)
    fixture = next(item for item in plan["resource_changes"] if item["address"] == RESOURCE)
    assert fixture["provider_name"] == PROVIDER
    change = fixture["change"]
    assert change["actions"] == ["create"], change
    resource_schema = plan["provider_schemas"][PROVIDER]["resource_schemas"]["terraform_data"]
    assert resource_schema["block"]["attributes"]["id"]["computed"] is True
    unknown = change["after_unknown"].get("id") is True
    observed = change["after"].get("id", "")
    diagnostics = [event["diagnostic"]["summary"] for event in events if event["type"] == "diagnostic"]
    status = next(event["test_summary"] for event in events if event["type"] == "test_summary")

    if during_plan:
        assert (unknown, observed, result.returncode, status["passed"]) == (False, VALUE, 0, 1)
        assert "Unknown condition value" not in diagnostics, diagnostics
    else:
        assert (unknown, observed, result.returncode, status["passed"]) == (True, "", 1, 0)
        assert "Unknown condition value" in diagnostics, diagnostics
    assert not any(case.rglob("*.tfstate*"))

    print(f"\n=== {case.name} ===")
    print(f"init -backend=false: {PROVIDER} built in")
    print("test -verbose -json: command=plan")
    print(json.dumps({"address": RESOURCE, "change": change}, sort_keys=True))
    print(json.dumps({"exit": result.returncode, "summary": status, "diagnostics": diagnostics}, sort_keys=True))
    return {
        "scope": scope, "override_during": phase, "command": "plan", "resource": RESOURCE,
        "after_unknown_id": str(unknown).lower(), "after_id": observed,
        "pass_count": status["passed"], "exit": result.returncode, "diagnostic": " | ".join(diagnostics),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("terraform", type=Path)
    parser.add_argument("--tsv", type=Path)
    args = parser.parse_args()
    cli = args.terraform.resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="m41-terraform-") as scratch:
        root = Path(scratch)
        config = root / "terraform.rc"
        config.write_text("provider_installation {}\n")
        env = {"CHECKPOINT_DISABLE": "1", "TF_IN_AUTOMATION": "1", "TF_CLI_CONFIG_FILE": str(config), "LC_ALL": "C"}
        version = subprocess.check_output([str(cli), "version", "-json"], cwd=root, env=env, timeout=10)
        identity = json.loads(version)
        assert identity["terraform_version"] == VERSION, identity
        print(f'Terraform {VERSION}; {identity["platform"]}; {PROVIDER}')
        rows = [
            exercise(cli, root, scope, during_plan, env)
            for scope in ("mock_resource", "override_resource")
            for during_plan in (False, True)
        ]
    print("\nPASS: both default/plan pairs distinguish unknown from the known mock value")
    if args.tsv:
        with args.tsv.open("w", newline="") as output:
            writer = csv.DictWriter(output, fieldnames=list(rows[0]), delimiter="\t", lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
