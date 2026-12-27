// The answers of the rules that scan the whole firmware image (src/fw/facts-*.mjs, and a few of src/lab), kept by the host.
// A rule is a function of the image and its arguments alone, and an image has 32 MB: an E143 start asks some 20 of
// them. ruleOf(image, key, compute) is compute(), or, for the one image a host has armed (keepRules: node's
// host/rulestore.mjs, for the stock run-time image), the answer kept under key, which names the rule and every argument.
// Without a keeper (a browser, a patched image, a test's own image) nothing is kept and every rule runs.
let keeper = null;
// keeper: {image, of(key, compute)}, or null
export function keepRules(k) { keeper = k; }
export const ruleOf = (image, key, compute) => (keeper === null || keeper.image !== image ? compute() : keeper.of(key, compute));
