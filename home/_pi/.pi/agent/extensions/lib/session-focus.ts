/*
 * Pure helpers for the session-focus extension.
 *
 * Plain module (no default export) so pi does not auto-load it as an extension.
 */

export const FOCUS_ENTRY = "session-focus";

export type Entry = {
    type?: string;
    customType?: string;
    data?: unknown;
    message?: { role?: string; content?: unknown };
};

export function extractText(content: unknown): string {
    if (typeof content === "string") {
        return content;
    }
    if (!Array.isArray(content)) {
        return "";
    }
    return content
        .map((part) => {
            if (!part || typeof part !== "object") {
                return "";
            }
            const block = part as { type?: string; text?: string };
            return block.type === "text" && typeof block.text === "string" ? block.text : "";
        })
        .filter(Boolean)
        .join("\n");
}

export function buildFocusText(entries: Entry[], maxChars: number): string {
    const lines: string[] = [];
    for (const entry of entries) {
        if (entry.type !== "message" || !entry.message?.role) {
            continue;
        }
        const role = entry.message.role;
        if (role !== "user" && role !== "assistant") {
            continue;
        }
        const text = extractText(entry.message.content).trim();
        if (text) {
            lines.push(`${role === "user" ? "User" : "Assistant"}: ${text}`);
        }
    }
    return lines.join("\n").slice(-maxChars);
}

// Returns "" when nothing is left or the title has more than maxWords words.
export function cleanTopic(text: string, maxWords: number): string {
    const words = text
        .toLowerCase()
        .replace(/^\s*(session\s+)?title\s*:/, "")
        .replace(/[^\p{L}\p{N}\s-]/gu, " ")
        .split(/\s+/)
        .filter(Boolean);
    return words.length > maxWords ? "" : words.join(" ");
}

export function lastAutoName(entries: Entry[]): string | undefined {
    for (let i = entries.length - 1; i >= 0; i--) {
        const entry = entries[i]!;
        if (entry.type === "custom" && entry.customType === FOCUS_ENTRY) {
            const name = (entry.data as { name?: unknown } | undefined)?.name;
            return typeof name === "string" ? name : undefined;
        }
    }
    return undefined;
}
