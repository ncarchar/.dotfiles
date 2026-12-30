/*
 * F9: pick a code block from the assistant replies on this branch and copy it.
 * Reads the message Markdown, not the rendered screen.
 */
import { copyToClipboard, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";

import { codeBlocks } from "./lib/code-blocks";

const MAX_BLOCKS = 30;
const PREVIEW_WIDTH = 60;

export default function (pi: ExtensionAPI) {
    pi.registerShortcut("f9", {
        description: "Copy a code block from a reply",
        handler: async (ctx) => {
            const blocks = ctx.sessionManager
                .getBranch()
                .flatMap((e) => (e.type === "message" && e.message.role === "assistant" ? e.message.content : []))
                .flatMap((c) => (c.type === "text" ? codeBlocks(c.text) : []))
                .slice(-MAX_BLOCKS)
                .reverse();
            if (!blocks.length) {
                ctx.ui.notify("No code blocks in replies", "info");
                return;
            }
            // The number keeps labels unique, so the choice maps back to its block.
            const labels = blocks.map(({ lang, code }, i) => {
                const lines = code.split("\n");
                const preview = truncateToWidth(lines.find((l) => l.trim())!.trim(), PREVIEW_WIDTH);
                return `${i + 1}. ${lang || "text"} · ${lines.length} ${lines.length === 1 ? "line" : "lines"} · ${preview}`;
            });
            const choice = await ctx.ui.select("Copy code block", labels);
            if (choice === undefined) {
                return;
            }
            await copyToClipboard(blocks[labels.indexOf(choice)].code);
            ctx.ui.notify("Copied code block", "info");
        },
    });
}
