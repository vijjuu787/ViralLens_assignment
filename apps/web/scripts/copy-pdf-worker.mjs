import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const worker = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs");
const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public");
mkdirSync(publicDir, { recursive: true });
copyFileSync(worker, path.join(publicDir, "pdf.worker.min.mjs"));
