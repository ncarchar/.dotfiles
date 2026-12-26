/*
 * copy_to_clipboard tool. Runs in the pi host process, outside pi-sandbox,
 * because the sandbox blocks the unix sockets wl-copy and WSL interop need.
 */
import { Type } from "@earendil-works/pi-ai";
import { defineTool, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execFile } from "node:child_process";

const CMD = process.env.COV === "1" ? "/mnt/c/WINDOWS/system32/clip.exe" : "wl-copy";

const tool = defineTool({
    name: "copy_to_clipboard",
    label: "Copy to clipboard",
    description: "Copy text verbatim to the user's clipboard.",
    parameters: Type.Object({ text: Type.String({ description: "Text to copy" }) }),
    async execute(_id, params) {
        await new Promise<void>((resolve, reject) => {
            const child = execFile(CMD, (err) => (err ? reject(err) : resolve()));
            child.stdin?.end(params.text);
        });
        return { content: [{ type: "text", text: "Copied to clipboard." }], details: {} };
    },
});

export default function (pi: ExtensionAPI) {
    pi.registerTool(tool);
}
