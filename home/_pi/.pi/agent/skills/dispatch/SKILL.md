---
name: dispatch
description: Run planned work through worker agents, each in its own git worktree or side by side in the shared checkout with disjoint edit boundaries, verify the result yourself, ask before merging or committing, then clean up. Use when the user asks to dispatch, delegate, or farm out implementation work.
disable-model-invocation: true
argument-hint: "[slug | path to PLAN.md]"
allowed-tools:
    - Skill(commit)
    - Bash(git worktree *)
    - Bash(git merge *)
    - Bash(git branch *)
    - Bash(git status *)
    - Bash(git log *)
    - Bash(git diff *)
    - Bash(git rev-parse *)
    - Bash(~/.pi/agent/skills/dispatch/scripts/*)
---

# Dispatch

Delegate bounded units of work to `worker` agents. Verify the result yourself,
ask the user, then merge or commit and clean up. Never push.

Two modes:

- **Worktree** (default): one git worktree and branch per unit; the worker
  commits there.
- **Shared**: every worker edits the main checkout and never commits. Use it
  when the plan's `## Constraints` or the user forbid worktrees. Parallel
  safety comes only from disjoint edit boundaries, so they are required.

## Phase 1 - Preflight

1. If `.git` is absent, stop and ask the user.
2. Record the base branch: `git rev-parse --abbrev-ref HEAD`.
3. Run `git status --short`. Stop and ask if tracked files have uncommitted
   changes. Ignore untracked sandbox dotfile stubs (`.bashrc`, `.env`, ...).
4. Pick the mode. Shared mode: record the base SHA with `git rev-parse HEAD`.

## Phase 2 - Scope

1. Take the work from `__<slug>/PLAN.md` (see the `plan` skill) if an
   argument or an obvious plan exists, otherwise from the conversation.
   If `__<slug>/waves/` exists, take the first unchecked wave; its units come
   from that wave file. If that wave file is not written yet, write it and get
   it approved first (Phase 2 gate of the `plan` skill). Flip the master's
   wave line to `[~]`.
2. If the plan defines `## Unit` sections, use them as-is. Otherwise split the
   work into units that touch disjoint files.
   If units overlap, run them one after another, or ask the user.
3. For each unit write down: objective, edit boundary (exact files or `dir/`),
   and the one check that proves it works.
4. Shared mode: no file or `dir/` may fall in two parallel units' boundaries.
   Check this before dispatch; overlapping units run one after another.

## Phase 3 - Brief and dispatch

With a plan, write each brief to `__<slug>/briefs/<unit>.md` (overwrite on
every dispatch; generated, never hand-edited) and pass its content verbatim
as the task. A resumed or re-briefed worker gets the same file. The brief is,
in order:

1. "Sections go from general to specific; on conflict the later one wins."
2. The master's `## Constraints`, the wave's (or plan's) `## Shared`, then the
   unit's `## Unit <name>`, copied verbatim.
3. Absolute paths to any `__<slug>/ref/` files the unit needs, and to
   `PLAN.md` and the wave file as a fallback only. In worktree mode
   `__<slug>/` is absent from the worktree (gitignored), so paths point into
   the main checkout.
4. "Do not edit anything under `__<slug>/`; report plan changes instead."
5. The mode rules below.

Without a plan, write the same parts straight into the task.

**Worktree mode.** Per unit, with a short lowercase-hyphen `<unit>` name:

```
git worktree add -b <unit> ../<repo>-<unit> <base>
```

`cwd`: the worktree (absolute path). Rules: "commit on the current branch with
a conventional commit message"; "do not merge, push, switch branches, or touch
files outside the boundary".

**Shared mode.** No worktree. `cwd`: the main checkout. Rules: "other workers
edit this checkout at the same time; touch only files inside your boundary";
"do not commit, stage, stash, reset, or run any git command that writes".

Call `acp_delegate` with `agent: worker`. One unit: `async: false`. Several
units: `async: true`, then one `acp_delegate_wait` per runId (never poll). Do
not hard-cap a worker; set a `timeoutMinutes`.

## Phase 4 - Verify (parent does this, never the worker)

A worker's exit status and self-report prove nothing. A delegate can exit
non-zero after finishing the work (extension crash at shutdown), or exit 0
without doing it. Check git state:

1. Run the mechanical checks from the main checkout. Boundary entries are
   files or `dir/`. Exit 1 means fail; treat the printed `FAIL:` lines as the
   evidence.
   - Worktree mode, per unit (clean worktree, expected commits, diff inside
     the boundary):
     ```
     ~/.pi/agent/skills/dispatch/scripts/verify.sh <base> <unit> <boundary>...
     ```
   - Shared mode, once per wave with the union of all boundaries (HEAD
     unchanged, every changed file inside a boundary). Attribute each changed
     file to its unit by boundary.
     ```
     ~/.pi/agent/skills/dispatch/scripts/verify-shared.sh <base-sha> <boundary>...
     ```
2. Read the changed files. Run the unit's success check, plus the project's
   build/lint/test if one exists.
3. For non-trivial diffs, delegate a read-only `reviewer`.

If verification fails: report it with the evidence. Allow one retry (resume
the run with `resumeFrom`, or re-dispatch with the exact defect). A second
failure goes to the user. Leave the worktree, branch, or shared changes in
place.

## Phase 5 - Gate

STOP. Summarize each unit (commits or changed files, checks run) and call
`ask_user_question` with:

- Worktree mode: "Merge and clean up", "Merge only", "Leave it".
- Shared mode: "Commit per unit", "Leave uncommitted". If the plan forbids
  commits, offer only the summary.

Do not merge or commit without an answer.

## Phase 6 - Merge and clean up

**Worktree mode.** In the main checkout, per verified unit:

```
~/.pi/agent/skills/dispatch/scripts/merge.sh <base> <unit> [--keep]
```

It runs `git merge --ff-only`, removes the worktree, and deletes the branch.

- Exit 2 means the base moved (or is not checked out): ask whether to rebase
  the unit in its worktree or merge normally. Do not choose silently.
- "Merge only": pass `--keep`.

**Shared mode.** "Commit per unit": one commit per unit, staging only that
unit's boundary, using the `commit` skill.

Then, if a plan was used, tick its checkboxes and note the commit SHAs. With
waves, close the wave once all its units land (see Waves in the `plan` skill):
the wave summary and the next wave file go out in one message, and the next
wave starts only on the user's go-ahead.

## Escalation rules

- Raise issues to the user quickly; do not paper over them.
- If you are looping or stuck on the same problem, STOP and escalate.
- If a git/worktree command keeps failing, assume the sandbox (read-only
  mounts, denied paths, writes outside the repo). STOP and give the user the
  exact command to run. Do not keep retrying.
- Root-cause diagnosis stays in the parent; never hand a worker "go diagnose".
