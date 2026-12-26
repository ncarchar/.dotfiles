/*
 * Destructive bash patterns worth an explicit confirmation even inside
 * pi-sandbox, which allows writes in the repo and network access to github.com.
 *
 * Plain module (no default export) so pi does not auto-load it as an extension.
 */

// git, then any global options such as `-C path` or `-c k=v`, then the subcommand.
const GIT = String.raw`\bgit\b(?:\s+-\S+(?:\s+\S+)?)*?\s+`;
// Start of a command, so `git commit -m "fix reboot"` is not flagged.
const CMD = String.raw`(?:^|[;&|(\`])\s*(?:\S*/)?`;

export const UNSAFE_PATTERNS: { name: string; re: RegExp }[] = [
    { name: "sudo", re: /\bsudo\b/ },
    { name: "chmod 777", re: /\bchmod\s+(?:-\S+\s+)*0?777\b/ },
    { name: "docker system prune", re: /\bdocker\s+system\s+prune\b/ },
    { name: "git reset --hard", re: new RegExp(GIT + String.raw`reset\s+(?:\S+\s+)*?--hard\b`) },
    {
        name: "git push --force",
        re: new RegExp(GIT + String.raw`push\s+(?:\S+\s+)*?(?:--force\b|-\w*f\w*(?=\s|$)|\+\S)`),
    },
    { name: "rm -rf", re: /\brm\s+(?:\S+\s+)*?-\w*(?:[rR]\w*f|f\w*[rR])/ },
    { name: "shutdown", re: new RegExp(CMD + String.raw`shutdown\b`) },
    { name: "reboot", re: new RegExp(CMD + String.raw`reboot\b`) },
    { name: "tmux kill-server", re: /\btmux\s+kill-server\b/ },
];

/** The matching pattern's name, or undefined when the command is safe to run.
 *  shortcut: regex on the raw string, so a quoted `echo "git reset --hard"` still prompts;
 *  upgrade to real shell parsing if that annoys. */
export function isUnsafe(command: string): string | undefined {
    return UNSAFE_PATTERNS.find(({ re }) => re.test(command))?.name;
}
