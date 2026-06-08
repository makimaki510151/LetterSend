import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
const code = readFileSync(join(dir, "../js/letter-codec.js"), "utf8");
const fn = new Function(`${code}; return LetterCodec;`);
const LetterCodec = fn();

const data = { to: "テスト", body: "短い手紙" };
const v1 = await LetterCodec.encode(data, { version: "v1" });
const decodedV1 = await LetterCodec.decode(v1);
console.log("v1 ok:", decodedV1.pages[0] === "短い手紙");

const longBody = "あ".repeat(300);
const v2 = await LetterCodec.encode({ to: "長文", body: longBody });
console.log("v2 prefix:", v2.startsWith("v2."));
const decodedV2 = await LetterCodec.decode(v2);
console.log("v2 ok:", decodedV2.pages[0].length === 300);

const url = await LetterCodec.buildShareUrl(data, {
  viewBaseUrl: "https://example.github.io/LetterSend/view/",
});
console.log("share url:", url.includes("/view/#"));
