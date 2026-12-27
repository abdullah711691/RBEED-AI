import { readFile, writeFile, mkdir } from "node:fs/promises";
import { readdir } from "node:fs/promises";
import { brotliDecompressSync } from "node:zlib";
import { join } from "node:path";

const partsDir = "site-source";
const files = (await readdir(partsDir)).filter(x => /^part-\\d+\\.txt$/.test(x)).sort();
if (!files.length) throw new Error("Original frontend source parts are missing.");
const encoded = (await Promise.all(files.map(x => readFile(join(partsDir, x), "utf8")))).join("");
const html = brotliDecompressSync(Buffer.from(encoded, "base64"));
await mkdir("site", { recursive: true });
await writeFile("site/index.html", html);
console.log(`Restored original RBEED AI frontend (${html.length} bytes).`);
