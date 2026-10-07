# PMO — project management

The Project Management Office tracks the delivery of Aether: what is being built, where each piece stands, and a
dated status update for every implementation. It is the owner's single view of progress; the git history is its
audit trail.

| File | What | Updated |
| --- | --- | --- |
| [pipeline.md](pipeline.md) | The pipeline board: every work item with its stage, area, owner agent and last update | every implementation |
| [status-log.md](status-log.md) | Status updates, newest first: what changed, how it was verified, the commit, what is next | every implementation |

What is *built* in detail stays in [docs/developers/status-and-roadmap.md](../docs/developers/status-and-roadmap.md);
the PMO tracks *delivery* (stage, owner, dates, risks) and links there instead of repeating it.

## Pipeline stages

`Backlog` → `Next` → `In progress` → `Review` → `Done`, plus `Blocked` at any point (always with the reason and what
unblocks it).

| Stage | Means |
| --- | --- |
| Backlog | Agreed or proposed, not scheduled |
| Next | In the agreed order, to start after what is in progress |
| In progress | Code is being written |
| Review | Built; waiting on checks, the reviewer, or the owner's go-ahead to commit |
| Done | Verified and committed (the item names its commit subject) |
| Blocked | Cannot move; the row says why and who unblocks it |

## Work item ids

`AE-###`, numbered in order and never reused. A new implementation that is not already on the board gets the next
free id. The id goes at the start of the commit subject — `[AE-012] Add the trips API domain` — so
`git log --grep "AE-012"` finds every commit of an item.

## The rule (every implementation)

Set in [CLAUDE.md](../CLAUDE.md) § Project management and [agents/CHARTER.md](../agents/CHARTER.md) §4; the
procedure is the `aether-pmo-update` skill (`.claude/skills/aether-pmo-update/SKILL.md`), owned by the `aether-pmo`
agent.

1. Verify the change (the matching `aether-verify-*` skill) and sync the docs (`aether-docs-sync`).
2. Move the item on [pipeline.md](pipeline.md) and add one entry at the top of [status-log.md](status-log.md).
3. Commit the change and the PMO update together, staging only the files of that change, with `[AE-###]` in the
   subject. Local commit only: pushing waits for the owner.

Checks failing → no commit: the item goes to `Blocked` or stays `In progress`, and the log entry quotes the failure.

Last reviewed: 2026-10-08
