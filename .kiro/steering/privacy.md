---
inclusion: always
---
# Repository privacy

Treat access by source hosts, build services, and deployment providers as disclosure beyond the local machine, even when the repository is private.

- Never add personal contact details, local account names, home-directory paths, machine names, IDE user data, or credentials to tracked files or commit metadata.
- Use `Developer` in generated source headers instead of a person's or local account's name.
- Keep commit email addresses non-routable. The author display name may remain.
- Project identifiers required for signing and application identity, including Apple team, bundle, and app-group identifiers, are allowed.
- Before each commit, run `python3 scripts/check_repo_privacy.py --staged`. Before connecting or deploying the repository, run it with `--all`.
- If the checker reports a finding, remove the underlying data rather than bypassing the hook.
