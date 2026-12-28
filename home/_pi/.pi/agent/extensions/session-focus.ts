/*
 * Generates a few-word description of what this session is working on, shown
 * in the footer and used as the session name so /resume lists something
 * meaningful. Skips sessions whose name was set by hand, and records its own
 * titles as a custom entry to tell them apart. Runs once at session start, then
 * on every agent_settled (pi is idle, waiting for user input), not per turn.
 */
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

import { decide } from "./lib/jev";
import { buildFocusText, cleanTopic, FOCUS_ENTRY, lastAutoName, type Entry } from "./lib/session-focus";

/* Only regenerate when Jev is confident the title no longer fits. A higher bar
 * here flaps on borderline titles (e.g. p=0.67) and toggles between synonyms.
 */

const TITLE_ACCURATE_THRESHOLD = 0.4;

/* Small window keeps the title tracking the *recent* topic. A large window
 * dilutes new topics with old ones, so the title lags and Jev always says stale.
 */
const MAX_HISTORY_CHARS = 3000;
const PROMPT_TOPIC_WORDS = 4;
// Hard cap, a buffer over the prompt's ask; longer replies are dropped and the current title stays.
const MAX_TOPIC_WORDS = 6;

// Same model, as named by the anthropic and openrouter providers.
const TITLE_MODELS: [string, string][] = [
    ["anthropic", "claude-haiku-latest"],
    ["openrouter", "~anthropic/claude-haiku-latest"],
    ["openrouter", "anthropic/claude-haiku-latest"],
];

function titleModel(ctx: ExtensionContext) {
    for (const [provider, id] of TITLE_MODELS) {
        const model = ctx.modelRegistry.find(provider, id);
        if (model && ctx.modelRegistry.hasConfiguredAuth(model)) {
            return model;
        }
    }
    return ctx.model && ctx.modelRegistry.hasConfiguredAuth(ctx.model) ? ctx.model : undefined;
}

async function titleStillAccurate(title: string, history: string): Promise<boolean> {
    const state = { title, conversation: history };
    const questions = {
        title_accurate: {
            type: "noul" as const,
            instructions:
                "Does the current title accurately describe the most recent topic of this coding session?",
            criteria: {
                true: "The title accurately captures the most recent topic of discussion.",
                false: "The conversation has moved to a different topic, or the title is too vague or wrong.",
            },
        },
    };
    try {
        const { answers } = await decide(state, questions);

        const answer = answers.title_accurate;
        if (answer?.type === "noul") {
            return answer.noul >= TITLE_ACCURATE_THRESHOLD;
        }

        return false;
    } catch {
        // Jev failure (timeout, HTTP error) is non-fatal: keep the current title
        // so a Jev outage does not cost a model call on every settle. Silent by
        // design so it never reaches the prompt.
        return true;
    }
}

async function generateTopic(ctx: ExtensionContext, pi: ExtensionAPI): Promise<void> {
    const current = pi.getSessionName();
    const auto = lastAutoName(ctx.sessionManager.getEntries() as Entry[]);
    if (current && current !== auto) {
        return;
    }

    const history = buildFocusText(ctx.sessionManager.getBranch(), MAX_HISTORY_CHARS);
    if (!history.trim()) {
        return;
    }

    if (current && (await titleStillAccurate(current, history))) {
        return;
    }

    const model = titleModel(ctx);
    if (!model) {
        return;
    }

    const prompt = [
        `Write a specific 2-${PROMPT_TOPIC_WORDS} word title for this coding session. Include the subject and its focus (e.g. "programming conservation", not "programming"). The last messages matter most; ignore older topics unrelated to the latest one.`,
        ...(current
            ? [
                  `The current title is "${current}". If the latest topic is related to it, broaden the title to cover both; if it is unrelated, replace it with a title for the latest topic.`,
              ]
            : []),
        "Reply with only the title: no punctuation, no quotes, no explanation, no prefixes.",
        "",
        "<conversation>",
        history,
        "</conversation>",
    ].join("\n");

    const response = await ctx.modelRegistry.complete(
        model,
        {
            messages: [
                {
                    role: "user" as const,
                    content: [{ type: "text" as const, text: prompt }],
                    timestamp: Date.now(),
                },
            ],
        },
        {
            maxTokens: 256,
            sessionId: ctx.sessionManager.getSessionId(),
        }
    );

    const text = response.content
        .filter((c): c is { type: "text"; text: string } => c.type === "text")
        .map((c) => c.text)
        .join(" ");
    const topic = cleanTopic(text, MAX_TOPIC_WORDS);
    if (!topic) {
        return;
    }

    pi.setSessionName(topic);
    pi.appendEntry(FOCUS_ENTRY, { name: pi.getSessionName() ?? topic });
}

export default function sessionFocus(pi: ExtensionAPI) {
    let running = false;
    let stopped = false;

    const refresh = (ctx: ExtensionContext): void => {
        if (running || stopped) return;
        running = true;
        generateTopic(ctx, pi)
            .catch(() => {})
            .finally(() => {
                running = false;
            });
    };

    pi.on("session_start", async (_event, ctx) => {
        refresh(ctx);
    });

    pi.on("agent_settled", async (_event, ctx) => {
        refresh(ctx);
    });

    pi.on("session_shutdown", () => {
        stopped = true;
    });
}
