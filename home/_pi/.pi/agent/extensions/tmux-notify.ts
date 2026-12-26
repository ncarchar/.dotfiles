/*
 * Rings a chime and flags the tmux window (bell flag -> "!" in a yellow
 * window-status style) when Pi finishes a full turn (agent_settled). The
 * flag clears once the window is focused again.
 *
 * Sound uses paplay (PulseAudio/PipeWire) so it rings regardless of terminal
 * bell settings, and works from any tmux window.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execFile } from "node:child_process";
import { homedir } from "node:os";

const SOUNDS = `${homedir()}/.local/share/sounds`;
const TURN = `${SOUNDS}/pi-turn.mp3`;
const ASK = `${SOUNDS}/pi-ask.mp3`;

function ring(sound: string) {
    process.stdout.write("\x07");
    execFile("paplay", [sound], () => {});
}

export default function (pi: ExtensionAPI) {
    pi.on("agent_settled", () => ring(TURN));
    // A pending question blocks the turn, so agent_settled never fires for it.
    pi.on("tool_execution_start", (event) => {
        if (event.toolName === "ask_user_question") {
            ring(ASK);
        }
    });
}