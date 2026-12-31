import { spawn, execFile, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

// q5_0 is the default (size/quality sweet spot); q8_0 for max quality.
// small-q8_0 (~244MB) is the only smaller option and comes with a real quality drop.
const MODEL_DIR = `${process.env.HOME}/.local/share/whisper/models`;
const MODEL_NAMES = [
    "ggml-large-v3-turbo-q8_0.bin",
    "ggml-large-v3-turbo-q5_0.bin",
    "ggml-small-q8_0.bin",
];
const ACTIVE_FILE = `${MODEL_DIR}/active.txt`;
// Silero VAD drops silence, which stops whisper hallucinating text ("Thank you.") on quiet clips.
const VAD_NAME = "ggml-silero-v6.2.0.bin";
const VAD_MODEL = `${MODEL_DIR}/${VAD_NAME}`;
const WAV = "/tmp/pi-voice.wav";
const SOUND = `${homedir()}/.local/share/sounds/pi-turn.mp3`; // same chime as tmux-notify.ts
const DOWNLOADS = [
    ...MODEL_NAMES.map(
        (name) => `mkdir -p ~/.local/share/whisper/models && cd ~/.local/share/whisper/models && curl -L -o ${name} "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${name}"`,
    ),
    `VAD (optional, used when present): mkdir -p ~/.local/share/whisper/models && cd ~/.local/share/whisper/models && curl -L -o ${VAD_NAME} "https://huggingface.co/ggml-org/whisper-vad/resolve/main/${VAD_NAME}"`,
];

const modelPath = (name: string) => `${MODEL_DIR}/${name}`;

// Whisper always encodes a 30 s window (audio_ctx 1500, 50 per second); shrink it to the clip.
// The 768 floor avoids repetition loops: 512 + VAD looped on a 6 s clip with large-v3-turbo-q8_0.
// s16le mono 16 kHz = 32000 bytes per second.
const audioCtx = (wavBytes: number) => Math.min(1500, Math.max(768, Math.ceil((wavBytes / 32000) * 50) + 64));

let modelName = (() => {
    try {
        const saved = readFileSync(ACTIVE_FILE, "utf8").trim();
        if (MODEL_NAMES.includes(saved)) {
            return saved;
        }
    } catch {
        // first run, no saved choice
    }
    return MODEL_NAMES[1];
})();

export default function voice(pi: ExtensionAPI) {
    let recording: ChildProcess | null = null;
    let transcribing = false;

    async function stop(ctx: ExtensionContext) {
        if (!recording) {
            return;
        }
        const child = recording;
        recording = null;
        transcribing = true;
        ctx.ui.setStatus("voice", "transcribing...");
        // "close" already fired if parecord died or never started; awaiting it then hangs forever.
        const running = child.pid !== undefined && child.exitCode === null && child.signalCode === null;
        if (running) {
            await new Promise<void>((resolve) => {
                child.once("close", () => resolve());
                child.once("error", () => resolve());
                child.kill("SIGTERM");
            });
        }
        let text = "";
        try {
            const { stdout } = await execFileAsync(
                "whisper-cli",
                [
                    "-m", modelPath(modelName), "-f", WAV, "-nt", "-np",
                    "-ac", String(audioCtx(statSync(WAV).size)),
                    ...(existsSync(VAD_MODEL) ? ["--vad", "-vm", VAD_MODEL] : []),
                ],
                { encoding: "utf8" },
            );
            text = stdout.trim();
        } catch {
            ctx.ui.notify("Transcription failed (see /voice-help)", "error");
            return;
        } finally {
            transcribing = false;
            ctx.ui.setStatus("voice", undefined);
        }
        if (!text) {
            ctx.ui.notify("No speech detected", "warning");
            return;
        }
        // Leave the text in the editor for review; append so a half-typed prompt survives.
        const current = ctx.ui.getEditorText();
        ctx.ui.setEditorText(current ? `${current} ${text}` : text);
        execFile("paplay", [SOUND], () => {});
    }

    async function toggle(ctx: ExtensionContext) {
        if (transcribing) {
            return;
        }
        if (recording) {
            await stop(ctx);
        } else {
            rmSync(WAV, { force: true });
            recording = spawn(
                "parecord",
                ["--file-format=wav", "--format=s16le", "--rate=16000", "--channels=1", WAV],
                { stdio: "ignore" },
            );
            // Without a listener, a failed spawn (e.g. ENOENT) crashes pi.
            recording.on("error", (err) => {
                recording = null;
                ctx.ui.setStatus("voice", undefined);
                ctx.ui.notify(`Voice: ${err.message}`, "error");
            });
            ctx.ui.setStatus("voice", "recording (/voice or f10 to stop)");
        }
    }

    pi.registerShortcut("f10", {
        description: "Voice: press to start recording, press again to stop and insert the text into the prompt",
        handler: toggle,
    });

    pi.registerCommand("voice", {
        description: "Voice: start/stop recording and transcribe",
        handler: async (_args, ctx) => {
            await toggle(ctx);
        },
    });

    pi.registerCommand("voice-help", {
        description: "Show the commands to download the whisper and VAD models",
        handler: async (_args, ctx) => {
            ctx.ui.notify(DOWNLOADS.join("\n"), "info");
        },
    });

    pi.registerCommand("voice-model", {
        description: "Choose the whisper model used for transcription",
        handler: async (_args, ctx) => {
            const choice = await ctx.ui.select("Whisper model:", MODEL_NAMES);
            if (!choice) {
                return;
            }
            modelName = choice;
            mkdirSync(MODEL_DIR, { recursive: true });
            writeFileSync(ACTIVE_FILE, `${modelName}\n`);
            const downloaded = existsSync(modelPath(modelName));
            ctx.ui.notify(
                downloaded ? `Voice model: ${modelName}` : `${modelName} not downloaded yet (see /voice-help)`,
                downloaded ? "info" : "warning",
            );
        },
    });

    pi.on("session_shutdown", () => {
        recording?.kill();
        recording = null;
    });
}
