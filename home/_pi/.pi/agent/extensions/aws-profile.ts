/**
 * /aws - pick the AWS profile whose short-lived credentials the agent's bash gets.
 *
 * Runs `aws` in the pi process (outside the sandbox, so it can read ~/.aws and the
 * SSO cache) and exports only AWS_ACCESS_KEY_ID/SECRET/SESSION_TOKEN into
 * process.env. pi-sandbox's bash inherits process.env, and ~/.aws stays denied
 * inside the sandbox, so the agent cannot switch profiles or roles.
 *
 * shortcut: no auto-refresh; re-run /aws after the credentials expire.
 */

import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { fuzzyFilter, Input, Key, matchesKey, SelectList } from "@earendil-works/pi-tui";

const NONE = "(none: clear credentials)";
const VARS = ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"];
const SWITCHERS = ["AWS_PROFILE", "AWS_DEFAULT_PROFILE", "AWS_CONFIG_FILE", "AWS_SHARED_CREDENTIALS_FILE"];

// Credential cache lives under ~/.aws, which the sandbox hides from the agent.
const CACHE_DIR = join(homedir(), ".aws", "pi-agent-cache");
const MIN_LEFT_MS = 5 * 60 * 1000;

type Cached = { account: string; expiration: string; env: Record<string, string> };

// Encoded so a profile name containing `/` cannot leave CACHE_DIR.
const cacheFile = (profile: string) => join(CACHE_DIR, `${encodeURIComponent(profile)}.json`);

function readCache(profile: string): Cached | undefined {
    try {
        const c: Cached = JSON.parse(readFileSync(cacheFile(profile), "utf8"));
        return Date.parse(c.expiration) - Date.now() > MIN_LEFT_MS ? c : undefined;
    } catch {
        return undefined;
    }
}

const run = promisify(execFile);

async function aws(args: string[], env = process.env) {
    const p = run("aws", args, { encoding: "utf8", timeout: 30000, env });
    // Closed so a prompt (e.g. MFA) fails at once instead of waiting for the timeout.
    p.child.stdin?.end();
    return (await p).stdout;
}

// shortcut: also drops AWS_CONFIG_FILE/AWS_SHARED_CREDENTIALS_FILE, which our own `aws` calls
// would need; snapshot them at load if the host ever sets them.
function clearCreds() {
    for (const v of [...VARS, ...SWITCHERS]) {
        delete process.env[v];
    }
}

// fzf layout: input at the bottom, best match right above it, list padded to a fixed
// height so the input stays put. The list is rebuilt per keystroke because
// SelectList.setFilter only does prefix matching. Tab switches between the
// `-readonly` profiles (shown first) and the rest.
const ROWS = 10;

function pickProfile(ctx: ExtensionContext, options: string[]) {
    return ctx.ui.custom<string | undefined>((tui, theme, _kb, done) => {
        const input = new Input();
        input.focused = true;
        let list: SelectList;
        let readonly = true;
        const build = () => {
            const group = options.filter((o) => o === NONE || o.endsWith("-readonly") === readonly);
            // Copy before reversing: fuzzyFilter returns `group` itself for an empty query.
            const matches = [...fuzzyFilter(group, input.getValue(), (o) => o)].reverse();
            list = new SelectList(matches.map((o) => ({ value: o, label: o })), ROWS, {
                selectedPrefix: (t) => theme.fg("accent", t),
                selectedText: (t) => theme.fg("accent", t),
                description: (t) => theme.fg("muted", t),
                scrollInfo: (t) => theme.fg("dim", t),
                noMatch: (t) => theme.fg("warning", t),
            });
            list.onSelect = (item) => done(item.value);
            list.onCancel = () => done(undefined);
            list.setSelectedIndex(matches.length - 1);
        };
        build();
        return {
            render: (width: number) => {
                const rows = list.render(width);
                return [
                    theme.fg("accent", theme.bold(`AWS profile for the agent [${readonly ? "readonly" : "other"}]`)),
                    theme.fg("dim", "type to filter, tab readonly/other, up/down, enter select, esc cancel"),
                    // +1 for the scroll info line SelectList adds when it overflows.
                    ...Array(Math.max(ROWS + 1 - rows.length, 0)).fill(""),
                    ...rows,
                    ...input.render(width),
                ];
            },
            invalidate() {
                input.invalidate();
                list.invalidate();
            },
            handleInput(data: string) {
                if (matchesKey(data, Key.tab)) {
                    readonly = !readonly;
                    build();
                } else if ([Key.up, Key.down, Key.enter, Key.escape].some((k) => matchesKey(data, k))) {
                    list.handleInput(data);
                } else {
                    input.handleInput(data);
                    build();
                }
                tui.requestRender();
            },
        };
    });
}

export default function (pi: ExtensionAPI) {
    // Bumped on every change, so a slow export that was superseded cannot restore old credentials.
    let latest = 0;

    function reset(ctx: ExtensionContext) {
        latest++;
        clearCreds();
        ctx.ui.setStatus("aws", undefined);
    }

    // Exports credentials for `profile` (or clears them for null) and updates the footer.
    async function apply(ctx: ExtensionContext, profile: string | null) {
        reset(ctx);
        const id = latest;
        if (!profile) {
            ctx.ui.notify("Agent AWS credentials cleared", "info");
            return;
        }
        try {
            let c = readCache(profile);
            if (!c) {
                const x = JSON.parse(await aws(["configure", "export-credentials", "--profile", profile, "--format", "process"]));
                const env: Record<string, string> = {
                    AWS_ACCESS_KEY_ID: x.AccessKeyId,
                    AWS_SECRET_ACCESS_KEY: x.SecretAccessKey,
                };
                if (x.SessionToken) {
                    env.AWS_SESSION_TOKEN = x.SessionToken;
                }
                const whoami = ["sts", "get-caller-identity", "--query", "Account", "--output", "text"];
                const account = (await aws(whoami, { ...process.env, ...env })).trim();
                if (id !== latest) {
                    return;
                }
                c = { account, expiration: x.Expiration ?? "", env };
                if (x.Expiration) {
                    mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
                    writeFileSync(cacheFile(profile), JSON.stringify(c), { mode: 0o600 });
                }
            }
            Object.assign(process.env, c.env);
            ctx.ui.setStatus("aws", `${profile} (${c.account})`);
            ctx.ui.notify(`Agent AWS: ${profile}, expires ${c.expiration || "unknown"}`, "info");
        } catch (e) {
            if (id !== latest) {
                return;
            }
            ctx.ui.notify(`export-credentials failed (try: aws sso login --profile ${profile}): ${e}`, "error");
        }
    }

    pi.registerCommand("aws", {
        description: "Pick the AWS profile the agent's bash commands use",
        handler: async (_args, ctx) => {
            let profiles: string[];
            try {
                profiles = (await aws(["configure", "list-profiles"])).trim().split("\n").filter(Boolean);
            } catch (e) {
                ctx.ui.notify(`aws configure list-profiles failed: ${e}`, "error");
                return;
            }
            const choice = await pickProfile(ctx, [NONE, ...profiles]);
            if (!choice) {
                return;
            }
            const profile = choice === NONE ? null : choice;
            // Recorded before the slow export, so a later /aws-clear stays the last entry.
            pi.appendEntry("aws-profile", { profile });
            await apply(ctx, profile);
        },
    });

    pi.registerCommand("aws-clear", {
        description: "Clear the agent's AWS credentials and the cached copies",
        handler: async (_args, ctx) => {
            await apply(ctx, null);
            rmSync(CACHE_DIR, { recursive: true, force: true });
            pi.appendEntry("aws-profile", { profile: null });
        },
    });

    // Re-export on resume/reload from the last profile chosen in this session.
    pi.on("session_start", (_event, ctx) => {
        const last = ctx.sessionManager
            .getEntries()
            .filter((e: any) => e.type === "custom" && e.customType === "aws-profile")
            .pop() as { data?: { profile: string | null } } | undefined;
        if (last?.data?.profile) {
            // Not awaited, so a slow `aws` call cannot hold up startup.
            void apply(ctx, last.data.profile);
        } else {
            // A new or switched session must not inherit the previous session's credentials.
            reset(ctx);
        }
    });

    // A reload or session switch must not be overtaken by this instance's pending export.
    pi.on("session_shutdown", () => {
        latest++;
    });
}
