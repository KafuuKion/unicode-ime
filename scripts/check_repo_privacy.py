#!/usr/bin/env python3
"""Reject contact information and machine-local identifiers from the repository."""

from __future__ import annotations

import argparse
import getpass
import os
import re
import subprocess
import sys
from pathlib import Path

EMAIL_RE = re.compile(r"(?i)\b[A-Z0-9._%+-]+@([A-Z0-9.-]+\.[A-Z]{2,}|localhost)\b")
HOME_PATH_RE = re.compile(
    r"(?i)(?:/(?:Users|home)/[A-Z0-9._-]+|[A-Z]:\\Users\\[A-Z0-9._-]+)"
)
SAFE_EMAIL_DOMAINS = {
    "example.com",
    "example.net",
    "example.org",
    "localhost",
    "users.noreply.github.com",
    "users.noreply.gitlab.com",
}
GENERIC_ACCOUNT_NAMES = {"build", "developer", "root", "runner"}


def git(*args: str, text: bool = False) -> bytes | str:
    return subprocess.check_output(["git", *args], text=text)


def safe_email(address: str) -> bool:
    domain = address.rsplit("@", 1)[-1].lower()
    return domain in SAFE_EMAIL_DOMAINS or domain.endswith(".invalid")


def local_account_names() -> set[str]:
    candidates = {os.environ.get("USER", ""), os.environ.get("LOGNAME", "")}
    try:
        candidates.add(getpass.getuser())
    except OSError:
        pass
    return {
        value.lower()
        for value in candidates
        if len(value) >= 4 and value.lower() not in GENERIC_ACCOUNT_NAMES
    }


def tracked_files(staged: bool) -> list[str]:
    if staged:
        raw = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
    else:
        raw = git("ls-files", "-z")
    return [item.decode("utf-8") for item in raw.split(b"\0") if item]


def file_content(path: str, staged: bool) -> str:
    if staged:
        content = git("show", f":{path}")
    else:
        try:
            content = Path(path).read_bytes()
        except FileNotFoundError:
            return ""
    if b"\0" in content:
        return ""
    return content.decode("utf-8", errors="replace")


def check_identity(findings: list[str]) -> None:
    for kind in ("AUTHOR", "COMMITTER"):
        identity = git("var", f"GIT_{kind}_IDENT", text=True)
        match = re.search(r"<([^>]+)>", identity)
        if not match or not safe_email(match.group(1)):
            findings.append(f"Git {kind.lower()} email is a routable contact address")


def check_file(path: str, content: str, accounts: set[str], findings: list[str]) -> None:
    path_lower = path.lower()
    for account in accounts:
        account_re = re.compile(rf"(?i)(?<![A-Z0-9_]){re.escape(account)}(?![A-Z0-9_])")
        if account_re.search(path) or account_re.search(content):
            findings.append(f"{path}: contains the local account name")
            break

    if HOME_PATH_RE.search(path) or HOME_PATH_RE.search(content):
        findings.append(f"{path}: contains a local home-directory path")

    for match in EMAIL_RE.finditer(content):
        if not safe_email(match.group(0)):
            findings.append(f"{path}: contains a routable email address")
            break

    if "xcuserdata/" in path_lower or path_lower.endswith(".xcuserstate"):
        findings.append(f"{path}: contains IDE user-specific data")


def main() -> int:
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--staged", action="store_true", help="scan the staged snapshot")
    mode.add_argument("--all", action="store_true", help="scan all tracked working-tree files")
    args = parser.parse_args()

    findings: list[str] = []
    accounts = local_account_names()
    check_identity(findings)

    for path in tracked_files(staged=args.staged):
        check_file(path, file_content(path, staged=args.staged), accounts, findings)

    if findings:
        print("Repository privacy check failed:", file=sys.stderr)
        for finding in sorted(set(findings)):
            print(f"  - {finding}", file=sys.stderr)
        return 1

    scope = "staged files" if args.staged else "all tracked files"
    print(f"Repository privacy check passed for {scope}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
