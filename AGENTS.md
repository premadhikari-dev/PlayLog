# PlayLog working agreement

- Only commit when the owner explicitly asks for a commit. Push only on explicit request. Preserve existing uncommitted changes and untracked files.
- Start with [HANDOFF.md](HANDOFF.md), then inspect `git status --short` and the relevant code. The working tree may be ahead of GitHub.
- After each phase, update HANDOFF.md with what changed, how to verify it, checks actually run, limitations and the next concrete step. Update affected API or setup Markdown alongside code.
- Follow [frontend/AGENTS.md](frontend/AGENTS.md) for Next.js work. Keep real environment files and credentials private.
