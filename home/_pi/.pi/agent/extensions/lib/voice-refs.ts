/*
 * Annotates a voice transcript with file paths. The model only proposes
 * { phrase, path } pairs; this code does the insertion, so the transcript
 * itself is never rewritten. Plain module, not an extension.
 */
export interface FileRef {
    phrase: string;
    path: string;
}

/** Parse the model reply (optionally fenced) into refs; anything malformed yields []. */
export function parseRefs(reply: string): FileRef[] {
    const json = reply.replace(/```(?:json)?/g, "").trim();
    try {
        const parsed: unknown = JSON.parse(json);
        if (!Array.isArray(parsed)) {
            return [];
        }
        return parsed.filter(
            (r): r is FileRef => typeof r?.phrase === "string" && typeof r?.path === "string",
        );
    } catch {
        return [];
    }
}

/** Insert " (@path)" after each phrase found verbatim; paths must be in `files`. */
export function annotate(text: string, refs: FileRef[], files: Set<string>): string {
    const inserts = new Map<number, string>();
    for (const { phrase, path } of refs) {
        const at = phrase ? text.indexOf(phrase) : -1;
        if (at === -1 || !files.has(path)) {
            continue;
        }
        const end = at + phrase.length;
        inserts.set(end, `${inserts.get(end) ?? ""} (@${path})`);
    }
    let out = text;
    for (const end of [...inserts.keys()].sort((a, b) => b - a)) {
        out = out.slice(0, end) + inserts.get(end) + out.slice(end);
    }
    return out;
}
