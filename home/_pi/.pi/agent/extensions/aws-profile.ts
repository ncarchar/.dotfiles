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

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { fuzzyFilter, Input, Key, matchesKey, SelectList } from "@earendil-works/pi-tui";

const NONE = "(none: clear credentials)";
const VARS = ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"];
const SWITCHERS = ["AWS_PROFILE", "AWS_DEFAULT_PROFILE", "AWS_CONFIG_FILE", "AWS_SHARED_CREDENTIALS_FILE"];

// Credential cache lives under ~/.aws, which the sandbox hides from the agent.
const CACHE_DIR = join(homedir(), ".aws", "pi-agent-cache");
const MIN_LEFT_MS = 5 * 60 * 1000;

type Cached = { account: string; expiration: string; env: Record<string, string> };

function readCache(profile: string): Cached | undefined {
    try {
        const c: Cached = JSON.parse(readFileSync(join(CACHE_DIR, `${profile}.json`), "utf8"));
        return Date.parse(c.expiration) - Date.now() > MIN_LEFT_MS ? c : undefined;
    } catch {
        return undefined;
    }
}

const aws = (...args: string[]) =>
    execFileSync("aws", args, { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] });

// Input on top, SelectList below; the list is rebuilt per keystroke because
// SelectList.setFilter only does prefix matching.
function fuzzyPick(ctx: ExtensionContext, title: string, options: string[]) {
    return ctx.ui.custom<string | undefined>((tui, theme, _kb, done) => {
        const input = new Input();
        input.focused = true;
        let list: SelectList;
        const build = () => {
            const matches = fuzzyFilter(options, input.getValue(), (o) => o);
            list = new SelectList(matches.map((o) => ({ value: o, label: o })), Math.min(Math.max(matches.length, 1), 10), {
                selectedPrefix: (t) => theme.fg("accent", t),
                selectedText: (t) => theme.fg("accent", t),
                description: (t) => theme.fg("muted", t),
                scrollInfo: (t) => theme.fg("dim", t),
                noMatch: (t) => theme.fg("warning", t),
            });
            list.onSelect = (item) => done(item.value);
            list.onCancel = () => done(undefined);
        };
        build();
        return {
            render: (width: number) => [
                theme.fg("accent", theme.bold(title)),
                ...input.render(width),
                ...list.render(width),
                theme.fg("dim", "type to filter, up/down, enter select, esc cancel"),
            ],
            invalidate() {
                input.invalidate();
                list.invalidate();
            },
            handleInput(data: string) {
                if ([Key.up, Key.down, Key.enter, Key.escape].some((k) => matchesKey(data, k))) {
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
    // Exports credentials for `profile` (or clears them for null) and updates the footer.
    function apply(ctx: ExtensionContext, profile: string | null) {
        for (const v of VARS) {
            delete process.env[v];
        }
        if (!profile) {
            ctx.ui.setStatus("aws", undefined);
            ctx.ui.notify("Agent AWS credentials cleared", "info");
            return;
        }
        try {
            let c = readCache(profile);
            if (!c) {
                const x = JSON.parse(aws("configure", "export-credentials", "--profile", profile, "--format", "process"));
                const env: Record<string, string> = {
                    AWS_ACCESS_KEY_ID: x.AccessKeyId,
                    AWS_SECRET_ACCESS_KEY: x.SecretAccessKey,
                };
                if (x.SessionToken) {
                    env.AWS_SESSION_TOKEN = x.SessionToken;
                }
                Object.assign(process.env, env);
                const account = aws("sts", "get-caller-identity", "--query", "Account", "--output", "text").trim();
                c = { account, expiration: x.Expiration ?? "", env };
                if (x.Expiration) {
                    mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
                    writeFileSync(join(CACHE_DIR, `${profile}.json`), JSON.stringify(c), { mode: 0o600 });
                }
            }
            Object.assign(process.env, c.env);
            for (const v of SWITCHERS) {
                delete process.env[v];
            }
            ctx.ui.setStatus("aws", `${profile} (${c.account})`);
            ctx.ui.notify(`Agent AWS: ${profile}, expires ${c.expiration || "unknown"}`, "info");
        } catch (e) {
            for (const v of VARS) {
                delete process.env[v];
            }
            ctx.ui.setStatus("aws", undefined);
            ctx.ui.notify(`export-credentials failed (try: aws sso login --profile ${profile}): ${e}`, "error");
        }
    }

    pi.registerCommand("aws", {
        description: "Pick the AWS profile the agent's bash commands use",
        handler: async (_args, ctx) => {
            let profiles: string[];
            try {
                profiles = aws("configure", "list-profiles").trim().split("\n").filter(Boolean);
            } catch (e) {
                ctx.ui.notify(`aws configure list-profiles failed: ${e}`, "error");
                return;
            }
            const choice = await fuzzyPick(ctx, "AWS profile for the agent", [NONE, ...profiles]);
            if (!choice) {
                return;
            }
            const profile = choice === NONE ? null : choice;
            apply(ctx, profile);
            pi.appendEntry("aws-profile", { profile });
        },
    });

    pi.registerCommand("aws-clear", {
        description: "Clear the agent's AWS credentials and the cached copies",
        handler: async (_args, ctx) => {
            apply(ctx, null);
            rmSync(CACHE_DIR, { recursive: true, force: true });
            pi.appendEntry("aws-profile", { profile: null });
        },
    });

    // Re-export on resume/reload from the last profile chosen in this session.
    pi.on("session_start", async (_event, ctx) => {
        const last = ctx.sessionManager
            .getEntries()
            .filter((e: any) => e.type === "custom" && e.customType === "aws-profile")
            .pop() as { data?: { profile: string | null } } | undefined;
        if (last?.data?.profile) {
            apply(ctx, last.data.profile);
        } else {
            // A new or switched session must not inherit the previous session's credentials.
            for (const v of VARS) {
                delete process.env[v];
            }
            ctx.ui.setStatus("aws", undefined);
        }
    });
}
