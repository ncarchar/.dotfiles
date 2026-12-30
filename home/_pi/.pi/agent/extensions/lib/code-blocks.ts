/* Fenced code blocks from Markdown source, without the fences or their indentation. */
export type CodeBlock = { lang: string; code: string };

// shortcut: fences inside `>` blockquotes are skipped, strip the quote prefix if replies start using them
const FENCE = /^([ \t]*)(`{3,}|~{3,})(.*)$/;

export function codeBlocks(markdown: string): CodeBlock[] {
    const blocks: CodeBlock[] = [];
    const lines = markdown.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const [, indent, fence, info] = FENCE.exec(lines[i]) ?? [];
        // A backtick in the info string means inline code such as ```a``` at the start of a line.
        if (!fence || (fence[0] === "`" && info.includes("`"))) {
            continue;
        }
        const close = new RegExp(`^[ \\t]{0,${indent.length + 3}}${fence[0]}{${fence.length},}[ \\t]*$`);
        const strip = new RegExp(`^[ \\t]{0,${indent.length}}`);
        const body: string[] = [];
        while (++i < lines.length && !close.test(lines[i])) {
            body.push(lines[i].replace(strip, ""));
        }
        // No trailing newline, so pasting into a shell does not run the last command.
        const code = body.join("\n").replace(/\n+$/, "");
        if (code.trim()) {
            blocks.push({ lang: info.trim().split(/\s+/)[0], code });
        }
    }
    return blocks;
}
