/* Assert-based check for parseRefs/annotate.
 * Run: node --experimental-strip-types lib/voice-refs.test.ts */
import { annotate, parseRefs } from "./voice-refs.ts";

const assert = (cond: boolean, msg: string) => {
    if (!cond) {
        throw new Error("FAIL: " + msg);
    }
};

const files = new Set(["a/voice.ts", "b/jev.ts"]);
const text = "look at the voice extension and jev helper, thanks";

const refs = parseRefs('```json\n[{"phrase":"the voice extension","path":"a/voice.ts"},{"phrase":"jev helper","path":"b/jev.ts"}]\n```');
assert(refs.length === 2, "parses fenced json");
assert(
    annotate(text, refs, files) === "look at the voice extension (@a/voice.ts) and jev helper (@b/jev.ts), thanks",
    "inserts after each phrase",
);
assert(annotate(text, [{ phrase: "the voice extension", path: "x/invented.ts" }], files) === text, "drops unknown path");
assert(annotate(text, [{ phrase: "not spoken", path: "a/voice.ts" }], files) === text, "drops absent phrase");
assert(parseRefs("sorry, no files").length === 0, "garbage yields no refs");
assert(parseRefs('{"phrase":"x"}').length === 0, "non-array yields no refs");
