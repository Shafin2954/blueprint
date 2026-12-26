// Puts the runtime that runs the on-device sorter next to its model, and lists what a
// browser has to download. Runs before every build (and dev), so the runtime isn't in git.
import { copyFile, stat, writeFile } from "node:fs/promises";

const from = "node_modules/onnxruntime-web/dist";
const to = "public/sorter";
await copyFile(`${from}/ort.wasm.bundle.min.mjs`, `${to}/runtime.mjs`);
await copyFile(`${from}/ort-wasm-simd-threaded.wasm`, `${to}/runtime.wasm`);
const files = await Promise.all(["runtime.mjs", "runtime.wasm", "vocab.txt", "model.onnx"].map(async (name) => ({ name, bytes: (await stat(`${to}/${name}`)).size })));
await writeFile(`${to}/files.json`, JSON.stringify({ files }));
