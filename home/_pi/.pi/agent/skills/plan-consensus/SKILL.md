---
name: plan-consensus
description: Plan only, no edits. Dispatch n planners in parallel, diff their plans and pick the best, have two reviewers critique it, then show the final plan. Use when the user asks for a plan from several planners, a reviewed plan, or invokes /plan-consensus.
disable-model-invocation: true
argument-hint: "[n=2] <what to plan>"
---

# Plan consensus

Produce one reviewed plan from several independent planners. Plan only: nobody
edits files, and no delegate may either.

## Arguments

- A leading integer or `n=<int>` sets the planner count. Default 2, max 4.
- The rest is the request. Pass it to the planners verbatim.

## Steps

1. **Brief.** Read the code the request touches. If a decision would change the
   plan and the user can answer in seconds, ask now via `ask_user_question`
   (one batched call). Do not ask what you can default.
2. **Plan.** Launch `n` async `planner` delegates in one turn. Each task is
   self-contained: the request verbatim, repo and cwd, relevant paths and
   constraints you found, "plan only, no edits", and the fixed output template
   below. Give each a different lens so the plans differ:
   - minimal diff, fewest moving parts
   - most robust: edge cases, migration, data safety
   - best UX / cleanest API (for a third)
   - lowest risk to existing callers (for a fourth)
   Cap read-only runs with `toolBudget: { soft: 6, hard: 8, block: "*" }`
   unless the codebase is large; raise it then.
3. **Diff and select.** `acp_delegate_wait` once per runId. Account for every
   run; re-dispatch or `resumeFrom` any that failed. Compare the plans section
   by section (agreements, disagreements, one-sided ideas). Pick the best as the
   base and graft in better parts from the others. Keep a short table of what
   you chose and why.
4. **Review.** Launch two async `reviewer` delegates. Give each the original
   request, the chosen plan, and the repo context. Ask for critical, concrete
   feedback as `blocker` / `should-fix` / `nit`, each with a reason, plus
   anything the plan missed. Read-only.
5. **Final.** Fold in the feedback, rejecting items you disagree with. Show the
   plan, then a short "Changed after review" list (2 to 4 lines). Do not paste
   the intermediate plans or the diff table unless asked.

## Plan template (give to planners)

```
Goal
Data / DB
API / backend
UI
Migration / rollout
Risks
Open questions
Steps (ordered, exact files, acceptance criterion each)
```

Drop sections that do not apply. Be direct and succinct, complete in detail.

## Rules

- Parent keeps selection, merging, and the final judgment.
- Total cost is `n + 2` delegate runs; say so when n > 2.
- If the answer lives in a library's source, use the `sources` skill first.
- Do not write files unless the user asks to save the plan (then offer `/plan`).
