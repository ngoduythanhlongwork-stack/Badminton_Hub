// Puts the video-analysis runtime and model under public/ (both git-ignored):
//   public/ort/     ONNX Runtime Web's WebAssembly build, copied from node_modules (same version as the JS).
//   public/models/  the YOLOX "tiny" person detector (Megvii, Apache-2.0), downloaded once and checked by hash.
// Runs before `dev` and `build`. A failed download only warns: the analysis screen says the model is
// missing and every other page works. Run `npm run analysis:assets` again to retry.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME = ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"];
const MODEL = {
  file: "yolox_tiny.onnx",
  url: "https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_tiny.onnx",
  sha256: "427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7",
};

async function sha256(path) {
  return createHash("sha256")
    .update(await readFile(path))
    .digest("hex");
}

async function exists(path) {
  return stat(path).then(
    () => true,
    () => false,
  );
}

async function copyRuntime() {
  const from = join(root, "node_modules", "onnxruntime-web", "dist");
  const to = join(root, "public", "ort");
  await mkdir(to, { recursive: true });
  for (const file of RUNTIME) await copyFile(join(from, file), join(to, file));
}

async function fetchModel() {
  const directory = join(root, "public", "models");
  const target = join(directory, MODEL.file);
  if ((await exists(target)) && (await sha256(target)) === MODEL.sha256) return;
  await mkdir(directory, { recursive: true });
  const response = await fetch(MODEL.url);
  if (!response.ok) throw new Error(`${MODEL.url} answered ${response.status}`);
  const partial = `${target}.partial`;
  await writeFile(partial, Buffer.from(await response.arrayBuffer()));
  const hash = await sha256(partial);
  if (hash !== MODEL.sha256) {
    await rm(partial, { force: true });
    throw new Error(`${MODEL.file} has hash ${hash}, expected ${MODEL.sha256}`);
  }
  await rename(partial, target);
  console.log(`analysis-assets: downloaded ${MODEL.file}`);
}

await copyRuntime();
try {
  await fetchModel();
} catch (error) {
  console.warn(`analysis-assets: the detector model is missing (${error.message}). Video analysis will say so; everything else works.`);
}
