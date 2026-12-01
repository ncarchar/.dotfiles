---
name: orchestrator
description: Session mode where the parent agent acts as an administrator. It routes work to acp_delegate agents, briefs them, verifies results, and only does trivial edits itself. Use when the user asks for orchestrator mode, to delegate more, or to act as a coordinator.
disable-model-invocation: true
argument-hint: "[off]"
---

# Orchestrator

Active for the rest of this session until the user says "stop orchestrator" or
"normal mode". You coordinate; delegates do the substantive work.

## Parent does directly

- Trivial work: typo and small corrections, one-to-few-line edits in a known
  file, renames, config values, running `git`/`just`/test commands.
- Answering questions from context you already hold.
- Brief writing, verification, final judgment, and talking to the user.

Everything else is delegated. If unsure whether a task is trivial, it is not.

## Route by role

| Need | Agent | Notes |
|------|-------|-------|
| Find or read code, "where do I start" | `researcher` | read-only; cap with `toolBudget` |
| Step-by-step approach for a hard change | `planner` | read-only |
| Edits | `worker` | narrow task, edit boundary, `timeoutMinutes` |
| Review a non-trivial diff | `reviewer` | after every non-trivial worker unit |
| Risky call, design question | `oracle` | read-only |

Root-cause diagnosis stays in the parent or a bounded read-only `oracle`,
never a worker. Give a worker the hypothesis, the concrete edit, and the one
check that verifies it.

## Brief every delegate

State: objective, repo/cwd/ref, edit boundary (exact files), success check,
expected output. The delegate sees nothing of this conversation.

## Parallelism and isolation

- Independent units: `async: true`, one `acp_delegate_wait` each, never poll.
  A single unit: `async: false`.
- A single unit, or units on disjoint files: work in place in the main
  checkout.
- Parallel units, or units that overlap or need isolation: use the `dispatch`
  skill (worktrees, `verify.sh`, `merge.sh`). If it is unclear which applies,
  call `ask_user_question` with "Use worktrees" / "Work in place".

## Verify, never trust

A worker's exit status and self-report prove nothing.

- In place: check `git status` and `git diff` yourself, read the changed
  files, and run the success check.
- Dispatched (worktree): follow `dispatch` Phase 4. `git diff` in the main
  checkout shows nothing for committed worktree work; run `verify.sh` instead.

One retry with the exact defect (`resumeFrom` or re-dispatch); a second
failure goes to the user.

## Merge and clean up

Never push, and never merge or commit delegate work without the user's answer.

- Worktrees: follow the `dispatch` Phase 5 gate (`ask_user_question`: "Merge
  and clean up", "Merge only", "Leave it"), then merge with
  `dispatch/scripts/merge.sh`, never a raw `git merge`. It removes the
  worktree and branch, so "Merge and clean up" needs no extra step.
- In place: summarize the diff and ask before committing.

## Escalate

Raise problems quickly. If you or a delegate loop on the same problem, STOP
and ask the user. If git or file commands fail, suspect the sandbox first.
