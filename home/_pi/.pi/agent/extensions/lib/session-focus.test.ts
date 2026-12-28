/* Assert-based check for the session-focus helpers.
 * Run: node --experimental-strip-types lib/session-focus.test.ts */
import { buildFocusText, cleanTopic, FOCUS_ENTRY, lastAutoName, type Entry } from "./session-focus.ts";

const assert = (cond: boolean, msg: string) => {
    if (!cond) {
        throw new Error("FAIL: " + msg);
    }
};

const sample: Entry[] = [
    { type: "message", message: { role: "user", content: "Refactor the auth module to use JWT" } },
    {
        type: "message",
        message: {
            role: "assistant",
            content: [
                { type: "text", text: "On it" },
                { type: "toolCall", name: "read", arguments: {} },
            ],
        },
    },
    { type: "message", message: { role: "system", content: "" } },
];

const text = buildFocusText(sample, 3000);
assert(text.includes("User: Refactor the auth module to use JWT"), `user line: ${text}`);
assert(text.includes("Assistant: On it"), `assistant line: ${text}`);
assert(!text.includes("System"), `system dropped: ${text}`);

const cut = buildFocusText(sample, 10);
assert(cut.length <= 10, `truncated length: ${cut.length}`);
assert(cut === "Assistant: On it".slice(-10), `keeps the end: ${cut}`);

assert(cleanTopic('Title: "Tiger Conservation."', 4) === "tiger conservation", "strips title prefix, quotes, dot");
assert(cleanTopic("Session Title: auth jwt", 4) === "auth jwt", "strips session title prefix");
assert(cleanTopic("auth module jwt refactor", 4) === "auth module jwt refactor", "at the cap");
assert(cleanTopic("auth module jwt refactor plan", 4) === "", "over the cap is dropped");
assert(cleanTopic("session-focus haiku", 4) === "session-focus haiku", "keeps hyphen");
assert(cleanTopic("!!!", 4) === "", "nothing left");

const custom = (customType: string, name: unknown): Entry => ({ type: "custom", customType, data: { name } });
const entries: Entry[] = [
    custom(FOCUS_ENTRY, "first"),
    custom("other", "ignored"),
    { type: "message", message: { role: "user", content: "hi" } },
    custom(FOCUS_ENTRY, "second"),
    custom("other", "also ignored"),
];
assert(lastAutoName(entries) === "second", `last name: ${lastAutoName(entries)}`);
assert(lastAutoName([custom("other", "x"), sample[0]!]) === undefined, "none present");
assert(lastAutoName([]) === undefined, "empty");

console.log("PASS: buildFocusText, cleanTopic, lastAutoName");
