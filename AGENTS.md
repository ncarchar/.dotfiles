# This repo

Git-versioned dotfiles, managed with GNU stow and a Nix flake.

## Layout

- `home/<name>/` - stow packages. Contents link directly under `~`
  (`home/_pi/.pi/` -> `~/.pi/`, `home/_nvim/.config/nvim/` -> `~/.config/nvim/`).
  The `_` prefix is a package-name convention only.
- `nix/` - the flake: NixOS (`just main`) and home-manager for the work host
  (`just cov`), plus `modules/`.
- `ansible/` - playbook for hosts not managed by nix.
- `justfile` - task runner; `just -l` lists everything.

## Workflow

1. Edit files here under `home/<name>/`, never in `~` (those are stow symlinks).
2. `just stow` links all `home/` packages into `~`.
3. `just main` / `just cov` rebuild a host and commit.
4. `just _commit` commits and pushes a timestamped commit (use after manual edits).

## Todo (`~/todo/todo.md`)

The `todo` command (`home/_shell/.bashrc`) opens `~/todo/todo.md` in nvim.
Markdown checkbox keymaps (`<leader>i`/`o`/`O`/`x`) live in
`home/_nvim/.config/nvim/lua/plugin/vim_simple_todo.lua`.

## Rules

- This file documents conventions, not an inventory. A new package is just
  `home/_<name>/` plus `just stow`; adding one should not require editing this.
- Never commit runtime state or secrets. `~/.pi/agent/` holds real runtime
  files (sessions, git, npm, auth.json); `.gitignore` and the git global
  exclude cover `.env*`, credentials, and pi state.
- pi-sandbox makes `~/.pi` read-only and mounts `/dev/null` char-device stubs
  over the repo-root dotfiles, so `just stow` and `just _commit` (its
  `git add .` fails with "can only add regular files") must run outside the
  sandbox; the operator runs `just _commit`.
- If a git, file, or shell command fails inside an agent session, assume the
  sandbox (read-only mounts, `/dev/null` stubs, denied paths) is the cause
  before blaming the command or the repo. Do not keep retrying or work around
  it silently; escalate to the user with the exact command to run and handle
  whatever parts do work in-sandbox yourself.
- Settings are generated, not tracked. `just main` / `just cov` run
  `just _pi-settings <host>`, which merges `home/_pi/settings/settings.base.json`
  and `settings.<host>.json` into `~/.pi/agent/settings.json`. Edit the repo
  layer, never the live file (pi rewrites it at runtime).
- Char-device stubs at the repo root (`.bashrc`, `.zshrc`, `.gitconfig`, `.env`,
  `.mcp.json`) are `/dev/null` sandbox mounts, not repo files; ignore them.

## pi-bolt packages

Bun-only packages (e.g. `opensec-pi-*`) go under `piBolt.packages`, not
`packages`: Pi on Node cannot load them. `pi-bolt install` writes them to the
live settings.json; copy them into `settings.base.json` (or a host layer) so a
rebuild on a fresh machine keeps them. Never install both `opensec-pi-fff` and
`@ff-labs/pi-fff`: they register the same tools.

## Sandbox sockets

`home/_pi/.pi/agent/sandbox.json` has `allowAllUnixSockets: false`. On Linux
this is all or nothing: seccomp blocks `socket(AF_UNIX)`, and per-path
`allowUnixSockets` works on macOS only. With it on, sandboxed bash could run
commands on the host: `tmux run-shell`, `systemd-run --user`, `swaymsg exec`,
docker, the ssh agent.

- It was turned on in `137211d` for a herdr socket extension that no longer
  exists. Extensions run in the pi process, outside the sandbox, so no
  extension needs it, the tmux ones included.
- `denyRead` also lists `/tmp/tmux-1000`, `/run/user/1000/{bus,systemd,gcr}`
  and `/run/docker.sock`, as a backup for projects that turn sockets back on.
  Tested: each one fails to connect. The per-PID sockets (`sway-ipc.*`,
  `Alacritty-*.sock`, `nvim.*`) stay open, because Linux `denyRead` has no globs.
- Cost: the agent cannot use the nix daemon, `wl-copy` or WSL interop
  (`clip.exe`); the user runs `just main`/`just cov`. Clipboard copy goes
  through the `copy_to_clipboard` tool (`extensions/clipboard.ts`, host process).
  Per-project override: `.pi/sandbox.json`.
- If something needed breaks on the work host, add an override in that repo
  instead of flipping it globally.

## Pulling a package from unstable

The system flake pins nixpkgs to a stable `nixos-YY.MM` release (see
`nix/flake.nix`). This section is a reference for
when a package is only usable from `nixpkgs-unstable` (fix not yet backported).
The wiring may or may not be present in `nix/flake.nix` at any given time:
it exists only while some package actually needs unstable, and it is removed
once nothing does. How to add one:

- Add `inputs.nixpkgs-unstable.url = "github:nixos/nixpkgs/nixos-unstable"`
  (and set its lock entry) if it is not already there.
- In `nix/flake.nix`, define `unstableOverlay = final: prev: { ... }` mapping
  the override per package, and apply it via `mkPkgs`'s
  `overlays = [ unstableOverlay ]`.
- Plain package: pull from `unstablePkgs <system>` (an
  `import nixpkgs-unstable` with `allowUnfree = true`), e.g. `discord`.
- Package that must match a stable attribute path: pull from
  `nixpkgs-unstable.legacyPackages.<system>`, e.g. `pi-coding-agent`.

To move a package off unstable: drop its line from `unstableOverlay` once the
fix has backported to the pinned release, and remove the whole wiring if nothing else needs it.

## GPU (Radeon RX 7900 XTX)

Sapphire RX 7900 XTX (Navi 31, PCI `0000:03:00.0`): display output is dead - all
4 ports read "disconnected" even when the card is active with a monitor
attached, and POST shows a white VGA LED on both BIOS chips. Compute is healthy,
so the card is being RMA'd but still works for rendering. Display runs off the
iGPU (Raphael, PCI `0000:6c:00.0`) via USB-C; the dGPU renders via PRIME offload.

Config that supports this (in `nix/modules/configuration.nix`):

- `boot.kernelParams = [ "amdgpu.runpm=0" ]` - dGPU must stay out of runtime
  suspend; BACO resume hangs (`gfx resume -110`).
- `environment.sessionVariables.DRI_PRIME = "1"` - render everything on the
  dGPU by default, so no per-game `%command%` launch options.

On a new GPU: re-check or drop `runpm=0` and `DRI_PRIME=1`, and clear this section.

## Voice extension

`home/_pi/.pi/agent/extensions/voice.ts` is the pi voice extension. It needs
`whisper-cpp` and `pulseaudio` (`parecord`), both in core, from
`nix/modules/packages.nix`; keep both while it exists. An older, more refined
version with a `lib/voice-refs.ts` helper was deleted in
`44da77bc2ecccacd40df534df7106935ac1b02cb`; it is at the parent commit
`1eb9ce0247f5babeaeddb44603a8fb6c1db238bb`, e.g.
`git show 1eb9ce0:home/_pi/.pi/agent/extensions/voice.ts`.
