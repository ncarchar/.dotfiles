## Context

These are personal dotfiles in `~/.dotfiles`. `just stow` links `home/*` into `~`. NixOS desktop is "main" (sway/Wayland, `just main`). The WSL work machine is "cov" (`COV=1`, Home Manager, `just cov`). The pi coding agent runs every bash command, the agent's and the user's own `!` commands, inside pi-sandbox (bubblewrap). The policy lives in `home/_pi/.pi/agent/sandbox.json`, and `~/.pi/agent/sandbox.json` links to it.

**Recent change that broke copy:** `allowAllUnixSockets` was set to `false` in `sandbox.json`. This was a security fix: sandboxed bash could reach tmux, systemd, sway and others, and run commands on the host.
- On Linux this setting is all or nothing. A seccomp filter blocks `socket(AF_UNIX)`.
- Per-path `allowUnixSockets` works on macOS only, and a prompt cannot open a socket.
- Five socket paths were also added to `denyRead` as a backup: `/tmp/tmux-1000`, `/run/user/1000/{bus,systemd,gcr}` and `/run/docker.sock`.
- This change is settled. Do not propose flipping it globally.

**What broke:** the proofread skill's `scripts/copy.sh` copies stdin to the clipboard.
- With `COV=1` (WSL) it uses `clip.exe`. `sandbox.json` `allowRead` includes `/mnt/c/WINDOWS/system32/clip.exe`.
- Otherwise it uses `wl-copy`.
- Inside the sandbox, `wl-copy` now fails with: `Failed to connect to a Wayland server: Operation not permitted ... /run/user/1000/wayland-1`.
- `clip.exe` on WSL probably fails too, because WSL interop runs through a `/run/WSL/*_interop` socket. This is untested.

**Facts that matter for a fix:**
- pi extensions (`home/_pi/.pi/agent/extensions/*.ts`, importing `@earendil-works/pi-coding-agent`) run inside the pi host process, outside the sandbox. Existing examples: `tmux-notify.ts`, `tmux-state.ts` and `voice.ts`. So an extension can reach Wayland, tmux and `clip.exe`.
- `!i <cmd>` (from `interactive-shell.ts`) runs the command on the host, outside the sandbox.
- Output from the sandboxed bash tool is captured by pi and not written to the terminal. So an OSC 52 escape (a terminal "set clipboard" code) printed from the sandbox will not reach the terminal. One printed from an extension might, but tmux needs `set-clipboard` for that. Check `home/_tmux/.tmux.conf`.
- The agent cannot run nix commands in the sandbox, because the nix daemon socket is blocked. The user verifies with `just main` / `just cov`.

**Docs that mention this and may need an update after the fix:**
- `home/_pi/.pi/agent/AGENTS.md`, section `# sandbox: no unix sockets`. It lists `wl-copy` and `clip.exe` as blocked.
- `./AGENTS.md`, section `## Sandbox sockets`. Under "Cost" it mentions `wl-copy`.

**Files:**
- `home/_pi/.pi/agent/skills/proofread/scripts/copy.sh`
- `home/_pi/.pi/agent/skills/proofread/SKILL.md`
- `home/_pi/.pi/agent/sandbox.json`
- `home/_pi/.pi/agent/extensions/` (host-process examples: `tmux-notify.ts`, `voice.ts`, `interactive-shell.ts`)
- `home/_pi/.pi/agent/AGENTS.md`, `./AGENTS.md`
- `home/_tmux/.tmux.conf` and `home/_alacritty/.alacritty.toml` (only if you consider OSC 52)
- pi-sandbox docs: `~/.pi/agent/npm/node_modules/pi-sandbox/README.md`

**User preferences:**
- Smallest fix that works, and fixes that delete code are better.
- No new layers or config the problem does not need.
- Explain in plain, short English.
- Suggest edits first, and the user approves or gives feedback.
- The user commits with `just _commit`. Do not commit.

## Task

Fix the proofread skill's clipboard copy so it works again with `allowAllUnixSockets: false`, on both main (Wayland) and cov (WSL).

1. Read `copy.sh`, `SKILL.md` and one or two host-process extensions to learn the extension API: how to register a tool or command and how to spawn a process.
2. Confirm the current failure by running `echo x | ~/.pi/agent/skills/proofread/scripts/copy.sh` in the sandbox.
3. Propose the smallest working approach with its trade-offs. Likely options:
   - (a) A tiny extension that adds a copy tool or command, which runs `wl-copy` or `clip.exe` from the host process. Then delete `copy.sh` and point `SKILL.md` at the tool.
   - (b) The skill prints the text and the user copies it with `!i`.
   - (c) OSC 52 from an extension.

   Recommend one. Do not change the global socket setting.
4. After the user approves, implement it.
   - Update both AGENTS.md sections so they no longer say clipboard copy is blocked, or so they say how it now works.
   - Test on main if you can.
   - Note that cov/WSL needs a manual check by the user.
   - Delete the problem.md file
