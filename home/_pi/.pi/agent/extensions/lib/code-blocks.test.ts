/* Assert-based check for codeBlocks.
 * Run: node --experimental-strip-types lib/code-blocks.test.ts */
import { codeBlocks } from "./code-blocks.ts";

const check = (markdown: string, expected: [string, string][]) => {
    const actual = JSON.stringify(codeBlocks(markdown).map(({ lang, code }) => [lang, code]));
    if (actual !== JSON.stringify(expected)) {
        throw new Error(`FAIL: ${JSON.stringify(markdown)}\n  expected ${JSON.stringify(expected)}\n  got      ${actual}`);
    }
};

// The code's own indentation stays, prose and fences go.
check('Use:\n\n```ts\n  a: {\n      b: ["é"],\n  },\n```\n\nDone.', [["ts", '  a: {\n      b: ["é"],\n  },']]);
// A fence nested in a list loses the list's indentation only.
check("1. Run:\n\n     ```sh\n     if x; then\n       y\n\n     fi\n     ```\n2. Done", [["sh", "if x; then\n  y\n\nfi"]]);
check("~~~\n```\n~~~", [["", "```"]]);
check("````md\n```sh\nls\n```\n````", [["md", "```sh\nls\n```"]]);
// An unclosed fence (interrupted reply) runs to the end.
check("```sh\r\nls\r\n", [["sh", "ls"]]);
// A deeply indented fence is content, not the closing fence.
check("```py\ns = '''\n    ```\n'''\n```", [["py", "s = '''\n    ```\n'''"]]);
check("``` inline ``` text\nplain\n```\n\n```\n\nafter", []);
check("```a\n1\n```\n```b\n2\n```", [["a", "1"], ["b", "2"]]);

console.log("PASS: code-blocks");
