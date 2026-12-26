/* Assert-based check for isUnsafe.
 * Run: node --experimental-strip-types lib/unsafe-bash.test.ts */
import { UNSAFE_PATTERNS, isUnsafe } from "./unsafe-bash.ts";

const assert = (cond: boolean, msg: string) => {
    if (!cond) {
        throw new Error("FAIL: " + msg);
    }
};

assert(UNSAFE_PATTERNS.length === 9, `expected 9 patterns, got ${UNSAFE_PATTERNS.length}`);

const flagged: [string, string][] = [
    ["sudo ls", "sudo"],
    ["chmod 777 x", "chmod 777"],
    ["chmod -R 777 x", "chmod 777"],
    ["docker system prune -a", "docker system prune"],
    ["git reset --hard", "git reset --hard"],
    ["git  reset --hard HEAD~1", "git reset --hard"],
    ["git -C . reset --hard", "git reset --hard"],
    ["git push --force", "git push --force"],
    ["git push -f", "git push --force"],
    ["git push origin +main", "git push --force"],
    ["git -C /x push origin main --force", "git push --force"],
    ["rm -rf ~/code", "rm -rf"],
    ["rm -fr x", "rm -rf"],
    ["ls && shutdown now", "shutdown"],
    ["reboot", "reboot"],
    ["tmux kill-server", "tmux kill-server"],
];
for (const [command, name] of flagged) {
    assert(isUnsafe(command) === name, `expected \`${command}\` to be flagged as ${name}, got ${isUnsafe(command)}`);
}

const safe = [
    "ls -la",
    "echo x > f",
    "git status",
    "npm install left-pad",
    "rg release",
    'git commit -m "fix reboot"',
    "rg session_shutdown",
    "git push origin main",
    "git push --follow-tags",
    "rm -r dir",
    "rm -f file",
    "chmod 755 x",
];
for (const command of safe) {
    assert(isUnsafe(command) === undefined, `expected \`${command}\` not to be flagged`);
}

console.log(`PASS: ${flagged.length} flagged, ${safe.length} not flagged`);
