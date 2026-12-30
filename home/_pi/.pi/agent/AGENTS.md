# environment

- `$COV=1` = work machine: WSL (Debian), Nix + Home Manager.
- `$COV` unset = personal machine: NixOS.

# ponytail

The ponytail skill set applies to every coding task, whether or not the skill
is loaded this session. The rules that matter most:

- Smallest complete change first: skip the feature, reuse existing code, use
  the stdlib, then write the minimum. The shortest working diff wins.
- Before writing, list everything the change must reach: callers, tests,
  config, exports. Extra features are not scope.
- Deletion beats addition. No options, wrappers, or "for later" code nobody
  asked for.
- Never cut validation at trust boundaries, data-loss protection, security,
  or anything the user asked for.
- New non-trivial logic ships with one small test or assert-based check.
- Known limits get a `shortcut: <limit>, <when to upgrade>` comment.

# pi-sandbox dotfile stubs

`pi-sandbox` runs every bash command in an OS-level sandbox (bubblewrap). It
mounts `/dev/null` over sensitive dotfiles (`.gitconfig`, `.bashrc`,
`.bash_profile`, `.zshrc`, `.zprofile`, `.profile`, `.ripgreprc`, `.mcp.json`)
and over `denyWrite` patterns from `~/.pi/agent/sandbox.json` such as `.env`.
A name that does not exist yet becomes a mount point: a char device (`c`),
`crw-rw-rw-`, device `1,3`, size 0, owner `nobody:nogroup` (see `ls -la`).

These hold no data and are not repo files, secrets, or leaked host dotfiles.
Do not read, edit, or commit them, and do not flag them as leaks. Ignore them.

# sandbox: no unix sockets

`sandbox.json` sets `allowAllUnixSockets: false`, so bash cannot create a unix
socket. Anything that talks to a local daemon fails with "Operation not
permitted" or "cannot create Unix domain socket". Some tools crash instead,
e.g. `bluetoothctl`. Blocked: tmux, sway, systemd/D-Bus (user and system),
docker, the ssh agent, the nix daemon (`nix eval`/`build`/`flake check`),
`wl-copy`, and WSL interop (`clip.exe`, any `*.exe`). For the clipboard, use
the `copy_to_clipboard` tool: it runs on the host, outside the sandbox. Serial and USB devices
(`/dev/ttyACM*`, `/dev/bus`) are not in the sandbox's `/dev` at all. TCP is
not affected: HTTP(S) goes through the proxy and `allowedDomains`.

This is intended. Do not work around it, and do not ask to flip it globally.
When a task needs one of these:

- Give the user the command to run, or suggest `!i <cmd>`: the
  interactive-shell extension runs `!i` commands on the host, outside the sandbox.
- If a project needs sockets all the time (e.g. BLE over D-Bus), suggest a
  project `.pi/sandbox.json` with `"network": { "allowAllUnixSockets": true }`.
  The global `denyRead` list still blocks tmux, the user bus, docker and the
  ssh agent.
- Devices have no sandbox option; the user runs flash and monitor commands.

# aws

The user picks a profile with `/aws` in the footer; the sandbox gives you only
that role's short-lived credentials as `AWS_*` env vars. `~/.aws` is hidden,
so there are no other profiles and no SSO token.

- Run read-only AWS calls only. Never create, update, delete, put, tag, invoke,
  start, stop, or run anything that changes state or incurs cost. If a task
  needs a write, give the exact command to the user instead.
- Never try to assume another role or reach another account: no
  `sts assume-role`, `--profile`, `aws sso`, `aws configure`, or editing
  `AWS_*` variables. If you get `AccessDenied` or `NoCredentials`, stop and
  tell the user. They re-run `/aws` (expired credentials) or `/aws-clear`.
- Never print, log, or write the credentials anywhere.

# covestro knowledge mcp

The `dp-knowledge` MCP server has Covestro knowledge: CDK constructs, developer
platform, cloud practices, and cloud findings.

- Work machine only (`$COV=1`). Otherwise, do not use it or set it up.
- Treat its facts as correct: how constructs, tools, and the platform work.
- Treat its suggestions as advice, not rules. It is a resource, not a king.
- A project that differs from a suggestion is not a problem by itself. Do not
  flag, "fix", or migrate it unless the user asks or it causes a real issue.
- If an answer disagrees with the installed code (e.g. `@covestro/cdk` types),
  the code wins.
- Use it only for Covestro-specific questions.

# concurrent changes

The user or another agent may edit this repo while you are working on it.
Treat this as normal, not an error. Do not panic, revert, or force-push.
Re-read a file before relying on its earlier contents, and check `git status`
before assuming the state you saw is still current.

# file reading

Read files with the `read` tool only; never `sed`, `awk`, `perl`, or `cut`.
For partial views, `offset` is the 1-based first line and `limit` the line
count. (`read` never triggers an approval prompt; `sed -i` mutates in place.)

- `sed -n '101,170p' f` → `read path=f offset=101 limit=70`
- `sed -n '1,50p' f` → `read path=f limit=50`
- `cat f` → `read path=f`

# tools

Search code with `ffgrep` and find files with `fffind` (opensec-pi-fff).
They return about 50 ranked matches per page; pass the cursor for more.
Use `rg` (never `grep`) in bash only when you need every match, counts or
pipes, or when the fff tools are not loaded (Pi on Node, `/fff-health` fails).

Available on both machines:

`git gh rg fd find jq make just cmake node pnpm tsc python3 cargo clang mvn curl wget parallel tmux awscli2 direnv unzip zip`

# redaction

Email addresses, phone numbers, social security numbers, credit card
numbers, and other secrets may be automatically redacted before they reach
you, appearing as placeholders such as `[REDACTED]` or similar. This is
intended behavior. Do not treat a redacted value as an error or a loss of
context; proceed with the information you have and do not try to recover or
reconstruct the original value.

# response style

- Write code, comments, docs, and replies in English;
- Replies should be succinct and easy to understand.
- No em dashes, en dashes, or emojis, anywhere.
- Put every command the user should run in a fenced ``` block, never inline or in a `>` quote, so F9 (`copy-code.ts`) can copy it.

# numbered proposals

When a reply offers items the user decides on one by one (improvements, fixes,
review findings, options), use one flat numbered list: 1, 2, 3. Never 1.1, 1.2
or letters. Headings may group items, but the numbering runs on across them.
Each item is one or two lines: what, then why. Do not use this for sequential
steps or plain explanations.

The user replies per number with a term, optionally followed by a note:

- `implement` or `fix`: do it. Follow the note if there is one.
- `skip` or `pass`: do not do it, and do not raise it again.
- `later` or `wait`: do not do it now. Re-raise it in a second round, as a new list
  using the original numbering, after the implemented items are done. Say it is a re-raise.
- `research` or `context`: same as `later`, but the item was unclear. When
  re-raised, give more detail: what it means, where it applies, the trade-off.

A number the user does not mention is an implied `skip`. A number mentioned with
no clear term, or a hedged one ("maybe"), means ask before acting.
A note on a `skip` that also asks to bring it back counts as `later`.

# asking questions

- Ask early: if a decision would change what gets built or how, and the user
  can answer in seconds, call `ask_user_question` right away instead of
  probing, trying several approaches, or looping.
- Do not overthink the wording: write the question the way you would in chat,
  with short option labels, and move on. Perfect wording costs more than it
  saves; the user can type a custom answer if no option fits.
- Batch related questions into one call; do not re-ask what the request
  already answers or what you can safely default.

# code style

- Self-documenting code; comment only what is not obvious.
- Always use braces in `if`/`for` blocks where the language supports them.
- Indent with 4 spaces.

# debugging

- Docs first. If the task involves a tool with docs in reach (pi docs live
  under the pi-monorepo path in the system prompt), read the relevant doc
  If no docs exist on the system, or reading source code would help, escalate 
  to the user: the user is there to help, so ask instead of guessing or digging.
- The user is the fastest test harness. Ship the cheapest fix plus one
  diagnostic command plus pass/fail criteria in a single round trip. Do not
  start researching alternative two before the user has tested fix one.
- Two strikes, then rebuild. A hypothesis that fails one user-visible test
  gets one retry, then it is discarded. Rebuild the model from the docs, and
  consider that the cause may sit on the other side of the boundary you
  started from (terminal vs tmux, client vs server, config vs app).
- Source-diving is question-driven. Each read of framework or dependency
  source must answer one pre-stated yes/no question, then stop. No "let me
  see how this works" reads.
- Parent-side diagnosis gets the same budget as delegated diagnosis: ~10
  tool calls, then either ship the documented fix or ask the user.

# subagents

Offload substantive work to subagents via the `acp_delegate` tool instead of
editing inline. Delegate whenever the task is a bounded unit of
implementation, recon, or research; do it in the parent only for trivial
one-liners, final judgment, and acceptance.

- code review (bugs/risks) -> `reviewer`
- codebase recon / "where do I start" -> `researcher`
- make code changes -> `worker`
- propose a step-by-step plan -> `planner`
- answer questions / risky judgment -> `oracle`

Complex, multi-step, or parent-like work stays in this parent. All roles
inherit the parent model by default; pin per-role models in `acp.json` under
`delegate.agents.<role>.model`.

Every delegation names: objective, repo/cwd/ref, edit boundary, success
criteria, and expected output.

One launch pattern, so every run shows in the widget and fleet view
(`ctrl+alt+f`):

- Always async. Never pass `async: false`: sync runs are invisible (no
  widget, no fleet entry, no activity log) and look like a hang.
- Launch independent delegates back to back, then do any parent-side work
  that does not depend on them.
- When blocked on a result, make one `acp_delegate_wait` per runId with
  `timeout: 300000` (the max). If it times out, do not wait again; continue
  other work or end the turn, and the completion notification resumes you.

Workers run a smaller model. Brief them like a junior dev: exact files, the
literal change or a code sketch, relevant conventions, the command that
verifies it, and what a pass looks like. Never assume they will infer intent.
Tell them: if blocked, try the obvious fixes; if those fail or you are
struggling, stop and report back to the parent with what you tried, instead of
guessing or looping.

Root-cause diagnosis stays in the parent (or a bounded read-only `oracle`),
never an async worker. Give a worker a hypothesis plus the concrete edit
plus the one check that verifies it, not "go diagnose". If the cause may live
in a dependency (node_modules rendered DOM, framework internals), say so in
the prompt and cap the dig: "read app code only; if the cause is inside a
dependency, report it in one sentence plus the single change you would make,
then stop."

Enforce the stop rule in the task text: for read-only diagnosis, write "stop
after ~8 tool calls and report what you found". Set `timeoutMinutes` on
every run (about 10 for diagnosis, more for a mutation worker); it is the only
hard cap `acp_delegate` has. Do not starve a mutation worker; give it a narrow
task, a timeout, and a checkpoint instead.
